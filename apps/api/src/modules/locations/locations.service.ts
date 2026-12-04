import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import {
  ConnectionType,
  DeviceBusinessStatus,
  DeviceConnectivityStatus,
  TrackingProfile,
} from '@mobiguard/shared-types';
import { RedisService } from '../../database/redis.service';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { DeviceIdentityService } from '../device-identity/device-identity.service';
import { DevicesRepository } from '../devices/devices.repository';
import { DeviceEntity } from '../devices/entities/device.entity';
import { DeviceAccessPolicy } from '../devices/policies/device-access.policy';
import { LocationHistoryQueryDto } from './dto/location-query.dto';
import {
  ClearLocationsResponseDto,
  DeleteLocationResponseDto,
  LatestLocationResponseDto,
  LocationPointDto,
  LocationStatusResponseDto,
  PaginatedLocationHistoryDto,
} from './dto/location-response.dto';
import {
  SubmitLocationDto,
  UpdateLocationStatusDto,
} from './dto/submit-location.dto';
import { UpdateLocationDto } from './dto/update-location.dto';
import { DeviceLocationEntity } from './entities/device-location.entity';
import { AuthenticatedDevice } from './guards/device-auth.guard';
import { LocationsGateway } from './locations.gateway';
import { LocationsRepository } from './locations.repository';

const MAX_FUTURE_SKEW_MS = 300_000;

@Injectable()
export class LocationsService {
  private readonly minIntervalSeconds: number;
  private readonly staleAfterSeconds: number;

  constructor(
    private readonly locationsRepository: LocationsRepository,
    private readonly devicesRepository: DevicesRepository,
    private readonly deviceAccessPolicy: DeviceAccessPolicy,
    private readonly deviceIdentityService: DeviceIdentityService,
    private readonly locationsGateway: LocationsGateway,
    private readonly auditService: AuditService,
    configService: ConfigService,
    @Optional() private readonly redisService?: RedisService,
  ) {
    this.minIntervalSeconds = configService.get<number>(
      'LOCATION_MIN_INTERVAL_SECONDS',
      5,
    );
    this.staleAfterSeconds = configService.get<number>(
      'LOCATION_STALE_AFTER_SECONDS',
      900,
    );
  }

  async submitLocation(
    authDevice: AuthenticatedDevice,
    dto: SubmitLocationDto,
  ): Promise<LocationPointDto> {
    const device = await this.requireAuthorizedTelemetryDevice(authDevice);
    return this.persistAuthorizedLocation(device, dto);
  }

  async checkInLocation(
    actor: AuthenticatedUser,
    deviceId: string,
    dto: SubmitLocationDto,
    meta: { ipAddress: string | null; userAgent: string | null },
  ): Promise<LocationPointDto> {
    const device = await this.requireManageableDevice(deviceId, actor);

    if (
      device.businessStatus === DeviceBusinessStatus.UNLINKED ||
      device.businessStatus === DeviceBusinessStatus.SUSPENDED
    ) {
      throw new ForbiddenException(
        'Device is not permitted to report telemetry',
      );
    }

    const pointDto = await this.persistAuthorizedLocation(device, dto, {
      enforceMinInterval: false,
    });
    await this.auditService.record({
      actorUserId: actor.sub,
      action: 'DEVICE_WEB_GPS_CHECKIN',
      resourceType: 'device',
      resourceId: device.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: {
        deviceCode: device.deviceCode,
        platform: device.platform,
        provider: dto.provider,
        accuracyMeters: pointDto.accuracyMeters,
        locationId: pointDto.id,
      },
    });
    return pointDto;
  }

  private async persistAuthorizedLocation(
    device: DeviceEntity,
    dto: SubmitLocationDto,
    options: { enforceMinInterval?: boolean } = {},
  ): Promise<LocationPointDto> {
    const enforceMinInterval = options.enforceMinInterval ?? true;
    const recordedAt = this.parseAndValidateTimestamp(dto.recordedAt);

    if (!device.trackingConsent) {
      throw new ForbiddenException(
        'Tracking consent is required before submitting device coordinates',
      );
    }

    if (dto.clientEventId) {
      const existing = await this.locationsRepository.findByClientEventId(
        device.id,
        dto.clientEventId,
      );
      if (existing) {
        return LocationPointDto.fromEntity(existing, this.staleAfterSeconds);
      }
    }

    const isRecoveryMode =
      device.businessStatus === DeviceBusinessStatus.STOLEN ||
      device.businessStatus === DeviceBusinessStatus.RECOVERY_IN_PROGRESS;

    if (enforceMinInterval && !isRecoveryMode && this.minIntervalSeconds > 0) {
      const latest = await this.locationsRepository.findLatestByDeviceId(
        device.id,
      );
      if (latest) {
        const elapsedSeconds =
          (Date.now() - latest.receivedAt.getTime()) / 1000;
        if (elapsedSeconds < this.minIntervalSeconds) {
          throw new HttpException(
            `Location updates limited to once every ${this.minIntervalSeconds}s`,
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }
      }
    }

    const now = new Date();
    const wasOffline =
      device.connectivityStatus !== DeviceConnectivityStatus.ONLINE;

    const saved = await this.locationsRepository.createLocation({
      deviceId: device.id,
      clientEventId: dto.clientEventId ?? null,
      latitude: dto.latitude,
      longitude: dto.longitude,
      accuracyMeters: dto.accuracyMeters,
      altitudeMeters: dto.altitudeMeters ?? null,
      speedMps: dto.speedMps ?? null,
      headingDegrees: dto.headingDegrees ?? null,
      batteryLevel: dto.batteryLevel ?? null,
      connectionType: dto.connectionType,
      provider: dto.provider,
      notes: dto.notes?.trim() || null,
      recordedAt,
    });

    await Promise.all([
      this.devicesRepository.updateDevice(device.id, {
        connectivityStatus: DeviceConnectivityStatus.ONLINE,
        lastSeenAt: now,
      }),
      this.locationsRepository.upsertPermissionStatus({
        deviceId: device.id,
        consentGranted: true,
        foregroundPermissionGranted: dto.foregroundPermissionGranted ?? true,
        backgroundPermissionGranted: dto.backgroundPermissionGranted ?? true,
        gpsEnabled: true,
        connectionType: dto.connectionType,
        lastStatusAt: now,
      }),
    ]);

    const pointDto = LocationPointDto.fromEntity(saved, this.staleAfterSeconds);

    if (wasOffline) {
      this.locationsGateway.emitDeviceOnline(device.ownerUserId, {
        deviceId: device.id,
        deviceCode: device.deviceCode,
        lastSeenAt: now,
      });
    }
    this.locationsGateway.emitLocationUpdated(device.ownerUserId, pointDto);
    await this.syncRealtimeCache(device.id, pointDto);

    return pointDto;
  }

  async updateLocationStatus(
    authDevice: AuthenticatedDevice,
    dto: UpdateLocationStatusDto,
  ): Promise<LocationStatusResponseDto> {
    const statusAt = dto.recordedAt
      ? this.parseAndValidateTimestamp(dto.recordedAt)
      : new Date();
    const device = await this.requireAuthorizedTelemetryDevice(authDevice);
    const previous =
      await this.locationsRepository.findPermissionStatusByDeviceId(device.id);

    const now = new Date();
    const wasOffline =
      device.connectivityStatus !== DeviceConnectivityStatus.ONLINE;

    const [, updatedPermission, latestLocation] = await Promise.all([
      this.devicesRepository.updateDevice(device.id, {
        connectivityStatus: DeviceConnectivityStatus.ONLINE,
        lastSeenAt: now,
      }),
      this.locationsRepository.upsertPermissionStatus({
        deviceId: device.id,
        consentGranted: device.trackingConsent,
        foregroundPermissionGranted: dto.foregroundPermissionGranted,
        backgroundPermissionGranted: dto.backgroundPermissionGranted,
        gpsEnabled: dto.gpsEnabled,
        connectionType: dto.connectionType ?? null,
        trackingProfile: dto.trackingProfile,
        lastStatusAt: statusAt,
      }),
      this.locationsRepository.findLatestByDeviceId(device.id),
    ]);

    const permissionsChanged =
      !previous ||
      previous.foregroundPermissionGranted !==
        dto.foregroundPermissionGranted ||
      previous.backgroundPermissionGranted !==
        dto.backgroundPermissionGranted ||
      previous.gpsEnabled !== dto.gpsEnabled;

    if (permissionsChanged) {
      await this.devicesRepository.recordEvent({
        deviceId: device.id,
        eventType: 'DEVICE_LOCATION_PERMISSION_CHANGED',
        actorUserId: device.ownerUserId,
        payload: {
          foregroundPermissionGranted: dto.foregroundPermissionGranted,
          backgroundPermissionGranted: dto.backgroundPermissionGranted,
          gpsEnabled: dto.gpsEnabled,
        },
      });
      this.locationsGateway.emitPermissionChanged(device.ownerUserId, {
        deviceId: device.id,
        foregroundPermissionGranted: dto.foregroundPermissionGranted,
        backgroundPermissionGranted: dto.backgroundPermissionGranted,
        gpsEnabled: dto.gpsEnabled,
        recordedAt: statusAt,
      });
    }

    if (wasOffline) {
      this.locationsGateway.emitDeviceOnline(device.ownerUserId, {
        deviceId: device.id,
        deviceCode: device.deviceCode,
        lastSeenAt: now,
      });
    }

    device.connectivityStatus = DeviceConnectivityStatus.ONLINE;
    device.lastSeenAt = now;

    return this.buildLocationStatusDto(
      device,
      updatedPermission,
      latestLocation?.recordedAt ?? null,
    );
  }

  async getLatestLocation(
    actor: AuthenticatedUser,
    deviceId: string,
  ): Promise<LatestLocationResponseDto> {
    const device = await this.requireReadableDevice(actor, deviceId);
    const latest = await this.locationsRepository.findLatestByDeviceId(
      device.id,
    );

    return {
      deviceId: device.id,
      deviceCode: device.deviceCode,
      businessStatus: device.businessStatus,
      connectivityStatus: device.connectivityStatus,
      trackingConsent: device.trackingConsent,
      hasLocation: latest !== null,
      location: latest
        ? LocationPointDto.fromEntity(latest, this.staleAfterSeconds)
        : null,
    };
  }

  async getLocationHistory(
    actor: AuthenticatedUser,
    deviceId: string,
    query: LocationHistoryQueryDto,
  ): Promise<PaginatedLocationHistoryDto> {
    const device = await this.requireReadableDevice(actor, deviceId);

    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    if (from && to && from.getTime() > to.getTime()) {
      throw new BadRequestException('"from" must be earlier than or equal to "to"');
    }

    const { items, total } = await this.locationsRepository.findHistory({
      deviceId: device.id,
      from,
      to,
      page: query.page,
      limit: query.limit,
    });

    await this.auditService.record({
      actorUserId: actor.sub,
      action: 'DEVICE_LOCATION_HISTORY_ACCESSED',
      resourceType: 'device',
      resourceId: device.id,
      metadata: { page: query.page, limit: query.limit, total },
    });

    return {
      items: items.map((point) =>
        LocationPointDto.fromEntity(point, this.staleAfterSeconds),
      ),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  async getLocationById(
    actor: AuthenticatedUser,
    deviceId: string,
    locationId: string,
  ): Promise<LocationPointDto> {
    const device = await this.requireReadableDevice(actor, deviceId);
    const entity = await this.locationsRepository.findById(
      device.id,
      locationId,
    );
    if (!entity) {
      throw new NotFoundException('Location record not found');
    }
    return LocationPointDto.fromEntity(entity, this.staleAfterSeconds);
  }

  async updateLocation(
    actor: AuthenticatedUser,
    deviceId: string,
    locationId: string,
    dto: UpdateLocationDto,
    meta: { ipAddress: string | null; userAgent: string | null },
  ): Promise<LocationPointDto> {
    const device = await this.requireManageableDevice(deviceId, actor);
    const existing = await this.locationsRepository.findById(
      device.id,
      locationId,
    );
    if (!existing) {
      throw new NotFoundException('Location record not found');
    }

    const updates: Partial<DeviceLocationEntity> = {};
    if (dto.latitude !== undefined) updates.latitude = dto.latitude;
    if (dto.longitude !== undefined) updates.longitude = dto.longitude;
    if (dto.accuracyMeters !== undefined) {
      updates.accuracyMeters = dto.accuracyMeters;
    }
    if (dto.altitudeMeters !== undefined) {
      updates.altitudeMeters = dto.altitudeMeters;
    }
    if (dto.connectionType !== undefined) {
      updates.connectionType = dto.connectionType;
    }
    if (dto.provider !== undefined) {
      updates.provider = dto.provider.trim() || existing.provider;
    }
    if (dto.notes !== undefined) {
      updates.notes = dto.notes === null ? null : dto.notes.trim() || null;
    }
    if (dto.recordedAt !== undefined) {
      updates.recordedAt = this.parseAndValidateTimestamp(dto.recordedAt);
    }

    const saved =
      Object.keys(updates).length > 0
        ? ((await this.locationsRepository.updateLocation(
            device.id,
            locationId,
            updates,
          )) ?? existing)
        : existing;

    const pointDto = LocationPointDto.fromEntity(saved, this.staleAfterSeconds);
    const latest = await this.locationsRepository.findLatestByDeviceId(
      device.id,
    );
    if (!latest || latest.id === saved.id) {
      this.locationsGateway.emitLocationUpdated(device.ownerUserId, pointDto);
      await this.syncRealtimeCache(device.id, pointDto);
    }

    await this.auditService.record({
      actorUserId: actor.sub,
      action: 'DEVICE_LOCATION_UPDATED',
      resourceType: 'device',
      resourceId: device.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: {
        locationId: saved.id,
        updatedFields: Object.keys(updates),
      },
    });

    return pointDto;
  }

  async deleteLocation(
    actor: AuthenticatedUser,
    deviceId: string,
    locationId: string,
    meta: { ipAddress: string | null; userAgent: string | null },
  ): Promise<DeleteLocationResponseDto> {
    const device = await this.requireManageableDevice(deviceId, actor);
    const deleted = await this.locationsRepository.deleteById(
      device.id,
      locationId,
    );
    if (!deleted) {
      throw new NotFoundException('Location record not found');
    }

    const nextLatest = await this.locationsRepository.findLatestByDeviceId(
      device.id,
    );
    await Promise.all([
      this.devicesRepository.updateDevice(device.id, {
        lastSeenAt: nextLatest?.recordedAt ?? null,
      }),
      nextLatest
        ? this.syncRealtimeCache(
            device.id,
            LocationPointDto.fromEntity(nextLatest, this.staleAfterSeconds),
          )
        : this.invalidateRealtimeCache(device.id),
      this.auditService.record({
        actorUserId: actor.sub,
        action: 'DEVICE_LOCATION_DELETED',
        resourceType: 'device',
        resourceId: device.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { locationId },
      }),
    ]);

    return { deleted: true, locationId };
  }

  async clearLocationHistory(
    actor: AuthenticatedUser,
    deviceId: string,
    meta: { ipAddress: string | null; userAgent: string | null },
  ): Promise<ClearLocationsResponseDto> {
    const device = await this.requireManageableDevice(deviceId, actor);
    const deletedCount = await this.locationsRepository.deleteAllByDeviceId(
      device.id,
    );

    await Promise.all([
      this.devicesRepository.updateDevice(device.id, {
        lastSeenAt: null,
      }),
      this.invalidateRealtimeCache(device.id),
      this.auditService.record({
        actorUserId: actor.sub,
        action: 'DEVICE_LOCATIONS_CLEARED',
        resourceType: 'device',
        resourceId: device.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { deletedCount },
      }),
    ]);

    return { deletedCount };
  }

  async streamDeviceLocations(
    actor: AuthenticatedUser,
    deviceId: string,
    req: Request,
    res: Response,
  ): Promise<void> {
    const device = await this.requireReadableDevice(actor, deviceId);

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const writeEvent = (eventName: string, payload: unknown): void => {
      if (res.writableEnded || res.destroyed) return;
      res.write(`event: ${eventName}\n`);
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    res.write('retry: 2000\n\n');

    const initialPoint = await this.readLatestRealtimePoint(device.id);
    let lastSignature = initialPoint
      ? this.buildPointSignature(initialPoint)
      : 'EMPTY';
    writeEvent('snapshot', {
      deviceId: device.id,
      location: initialPoint,
    });

    await new Promise<void>((resolve) => {
      let closed = false;
      let tickCount = 0;
      let checking = false;

      const finish = () => {
        if (closed) return;
        closed = true;
        clearInterval(pollTimer);
        clearTimeout(windowTimer);
        req.off?.('close', finish);
        if (!res.writableEnded) {
          res.end();
        }
        resolve();
      };

      const pollTimer = setInterval(() => {
        if (closed || checking) return;
        checking = true;
        tickCount += 1;

        void this.readLatestRealtimePoint(device.id)
          .then((latestPoint) => {
            if (closed) return;
            const nextSignature = latestPoint
              ? this.buildPointSignature(latestPoint)
              : 'EMPTY';
            if (nextSignature !== lastSignature) {
              lastSignature = nextSignature;
              writeEvent('location', latestPoint);
            } else if (tickCount % 8 === 0 && !res.writableEnded) {
              res.write(`: keepalive ${Date.now()}\n\n`);
            }
          })
          .catch(() => undefined)
          .finally(() => {
            checking = false;
          });
      }, 900);

      // Keep each SSE stream cycle well inside serverless function limits; client auto-reconnects seamlessly
      const windowTimer = setTimeout(finish, 18_000);
      req.on('close', finish);
    });
  }

  private realtimeCacheKey(deviceId: string): string {
    return `mobiguard:loc:latest:${deviceId}`;
  }

  private buildPointSignature(point: LocationPointDto): string {
    const isoTime =
      point.recordedAt instanceof Date
        ? point.recordedAt.toISOString()
        : String(point.recordedAt);
    return `${point.id}:${point.latitude}:${point.longitude}:${point.accuracyMeters}:${point.notes ?? ''}:${isoTime}`;
  }

  private async syncRealtimeCache(
    deviceId: string,
    point: LocationPointDto,
  ): Promise<void> {
    await this.redisService?.setJson(
      this.realtimeCacheKey(deviceId),
      point,
      3600,
    );
  }

  private async invalidateRealtimeCache(deviceId: string): Promise<void> {
    await this.redisService?.del(this.realtimeCacheKey(deviceId));
  }

  private async readLatestRealtimePoint(
    deviceId: string,
  ): Promise<LocationPointDto | null> {
    const cached = await this.redisService?.getJson<LocationPointDto>(
      this.realtimeCacheKey(deviceId),
    );
    if (cached && cached.id) {
      const recordedMs = new Date(cached.recordedAt).getTime();
      const ageSeconds = Number.isNaN(recordedMs)
        ? cached.ageSeconds
        : Math.max(0, Math.floor((Date.now() - recordedMs) / 1000));
      return {
        ...cached,
        ageSeconds,
        isStale: ageSeconds > this.staleAfterSeconds,
      };
    }

    const latest = await this.locationsRepository.findLatestByDeviceId(deviceId);
    if (!latest) {
      return null;
    }
    const dto = LocationPointDto.fromEntity(latest, this.staleAfterSeconds);
    await this.syncRealtimeCache(deviceId, dto);
    return dto;
  }

  async getLocationStatus(
    actor: AuthenticatedUser,
    deviceId: string,
  ): Promise<LocationStatusResponseDto> {
    const device = await this.requireReadableDevice(actor, deviceId);
    const [permission, latest] = await Promise.all([
      this.locationsRepository.findPermissionStatusByDeviceId(device.id),
      this.locationsRepository.findLatestByDeviceId(device.id),
    ]);

    return this.buildLocationStatusDto(
      device,
      permission,
      latest?.recordedAt ?? null,
    );
  }

  private async requireReadableDevice(
    actor: AuthenticatedUser,
    deviceId: string,
  ): Promise<DeviceEntity> {
    const device = await this.devicesRepository.findById(deviceId);
    if (!device) {
      throw new NotFoundException('Device not found');
    }
    this.deviceAccessPolicy.assertCanRead(actor, device);
    return device;
  }

  private async requireManageableDevice(
    deviceId: string,
    actor: AuthenticatedUser,
  ): Promise<DeviceEntity> {
    const device = await this.devicesRepository.findById(deviceId);
    if (!device) {
      throw new NotFoundException('Device not found');
    }
    this.deviceAccessPolicy.assertCanManage(actor, device);
    return device;
  }

  private async requireAuthorizedTelemetryDevice(
    authDevice: AuthenticatedDevice,
  ): Promise<DeviceEntity> {
    const device = await this.devicesRepository.findById(authDevice.deviceId);
    if (!device) {
      throw new UnauthorizedException('Device not recognized');
    }
    if (
      device.businessStatus === DeviceBusinessStatus.UNLINKED ||
      device.businessStatus === DeviceBusinessStatus.SUSPENDED
    ) {
      throw new ForbiddenException('Device is not permitted to report telemetry');
    }

    const keyActive = await this.deviceIdentityService.isKeyVersionActive(
      device.id,
      authDevice.keyVersion,
    );
    if (!keyActive) {
      throw new UnauthorizedException(
        'Device credential key version is no longer active',
      );
    }

    return device;
  }

  private parseAndValidateTimestamp(rawIso: string): Date {
    const parsed = new Date(rawIso);
    if (Number.isNaN(parsed.getTime())) {
      throw new BadRequestException('Invalid recordedAt timestamp');
    }
    if (parsed.getTime() - Date.now() > MAX_FUTURE_SKEW_MS) {
      throw new BadRequestException(
        'recordedAt cannot be significantly in the future',
      );
    }
    return parsed;
  }

  private buildLocationStatusDto(
    device: DeviceEntity,
    permission: {
      foregroundPermissionGranted: boolean;
      backgroundPermissionGranted: boolean;
      gpsEnabled: boolean;
      connectionType: ConnectionType | null;
      trackingProfile: TrackingProfile;
      lastStatusAt: Date;
    } | null,
    lastLocationRecordedAt: Date | null,
  ): LocationStatusResponseDto {
    const lastLocationAgeSeconds = lastLocationRecordedAt
      ? Math.max(
          0,
          Math.floor((Date.now() - lastLocationRecordedAt.getTime()) / 1000),
        )
      : null;

    return {
      deviceId: device.id,
      deviceCode: device.deviceCode,
      businessStatus: device.businessStatus,
      connectivityStatus: device.connectivityStatus,
      trackingConsent: device.trackingConsent,
      foregroundPermissionGranted:
        permission?.foregroundPermissionGranted ?? false,
      backgroundPermissionGranted:
        permission?.backgroundPermissionGranted ?? false,
      gpsEnabled: permission?.gpsEnabled ?? false,
      connectionType: permission?.connectionType ?? null,
      trackingProfile: permission?.trackingProfile ?? TrackingProfile.NORMAL,
      lastSeenAt: device.lastSeenAt,
      lastStatusAt: permission?.lastStatusAt ?? null,
      lastLocationRecordedAt,
      lastLocationAgeSeconds,
      isLocationStale:
        lastLocationAgeSeconds === null ||
        lastLocationAgeSeconds > this.staleAfterSeconds,
    };
  }
}
