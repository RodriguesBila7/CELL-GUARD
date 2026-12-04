import { EventEmitter } from 'node:events';
import {
  ForbiddenException,
  HttpException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import {
  ConnectionType,
  DeviceBusinessStatus,
  DeviceConnectivityStatus,
  TrackingProfile,
  UserRole,
  UserStatus,
} from '@mobiguard/shared-types';
import { AuditService } from '../../audit/audit.service';
import { RedisService } from '../../../database/redis.service';
import { AuthenticatedUser } from '../../auth/interfaces/authenticated-user.interface';
import { DeviceIdentityService } from '../../device-identity/device-identity.service';
import { DevicesRepository } from '../../devices/devices.repository';
import { DeviceEntity } from '../../devices/entities/device.entity';
import { DeviceAccessPolicy } from '../../devices/policies/device-access.policy';
import { DeviceLocationEntity } from '../entities/device-location.entity';
import { LocationPermissionEntity } from '../entities/location-permission.entity';
import { LocationsGateway } from '../locations.gateway';
import { LocationsRepository } from '../locations.repository';
import { LocationsService } from '../locations.service';

describe('LocationsService', () => {
  let locationsRepository: jest.Mocked<LocationsRepository>;
  let devicesRepository: jest.Mocked<DevicesRepository>;
  let deviceIdentityService: jest.Mocked<DeviceIdentityService>;
  let locationsGateway: jest.Mocked<LocationsGateway>;
  let auditService: jest.Mocked<AuditService>;
  let redisService: jest.Mocked<RedisService>;
  let locationsService: LocationsService;

  const owner: AuthenticatedUser = {
    sub: 'owner-1',
    phoneNumber: '+258841234567',
    role: UserRole.OWNER,
    status: UserStatus.ACTIVE,
  };

  const authDevice = {
    deviceId: 'device-1',
    deviceCode: 'MG-AABBCCDD',
    ownerUserId: 'owner-1',
    keyVersion: 1,
  };

  const activeDevice = {
    id: 'device-1',
    deviceCode: 'MG-AABBCCDD',
    ownerUserId: 'owner-1',
    businessStatus: DeviceBusinessStatus.ACTIVE,
    connectivityStatus: DeviceConnectivityStatus.OFFLINE,
    trackingConsent: true,
    lastSeenAt: null,
  } as DeviceEntity;

  beforeEach(() => {
    locationsRepository = {
      findByClientEventId: jest.fn().mockResolvedValue(null),
      createLocation: jest.fn(),
      findLatestByDeviceId: jest.fn().mockResolvedValue(null),
      findById: jest.fn().mockResolvedValue(null),
      updateLocation: jest.fn(),
      deleteById: jest.fn().mockResolvedValue(true),
      deleteAllByDeviceId: jest.fn().mockResolvedValue(0),
      findHistory: jest.fn(),
      findPermissionStatusByDeviceId: jest.fn().mockResolvedValue(null),
      upsertPermissionStatus: jest.fn().mockResolvedValue({
        deviceId: 'device-1',
        consentGranted: true,
        foregroundPermissionGranted: true,
        backgroundPermissionGranted: false,
        gpsEnabled: false,
        connectionType: ConnectionType.WIFI,
        trackingProfile: TrackingProfile.NORMAL,
        lastStatusAt: new Date(),
      } as LocationPermissionEntity),
    } as unknown as jest.Mocked<LocationsRepository>;

    devicesRepository = {
      findById: jest.fn().mockResolvedValue({ ...activeDevice }),
      updateDevice: jest.fn().mockResolvedValue({ ...activeDevice }),
      recordEvent: jest.fn().mockResolvedValue({}),
    } as unknown as jest.Mocked<DevicesRepository>;

    deviceIdentityService = {
      isKeyVersionActive: jest.fn().mockResolvedValue(true),
    } as unknown as jest.Mocked<DeviceIdentityService>;

    locationsGateway = {
      emitDeviceOnline: jest.fn(),
      emitLocationUpdated: jest.fn(),
      emitPermissionChanged: jest.fn(),
    } as unknown as jest.Mocked<LocationsGateway>;

    auditService = {
      record: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<AuditService>;

    redisService = {
      setJson: jest.fn().mockResolvedValue(undefined),
      getJson: jest.fn().mockResolvedValue(null),
      del: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<RedisService>;

    const configService = {
      get: jest.fn((key: string, fallback: unknown) => {
        if (key === 'LOCATION_MIN_INTERVAL_SECONDS') return 5;
        if (key === 'LOCATION_STALE_AFTER_SECONDS') return 900;
        return fallback;
      }),
    } as unknown as ConfigService;

    locationsService = new LocationsService(
      locationsRepository,
      devicesRepository,
      new DeviceAccessPolicy(),
      deviceIdentityService,
      locationsGateway,
      auditService,
      configService,
      redisService,
    );
  });

  it('persists authorized location and emits online + location events', async () => {
    const now = new Date();
    locationsRepository.createLocation.mockResolvedValue({
      id: 'loc-1',
      deviceId: 'device-1',
      clientEventId: 'evt-1',
      latitude: -25.9692,
      longitude: 32.5732,
      accuracyMeters: 10,
      altitudeMeters: null,
      speedMps: null,
      headingDegrees: null,
      batteryLevel: 90,
      connectionType: ConnectionType.MOBILE_DATA,
      provider: 'fused',
      recordedAt: now,
      receivedAt: now,
    } as DeviceLocationEntity);

    const point = await locationsService.submitLocation(authDevice, {
      latitude: -25.9692,
      longitude: 32.5732,
      accuracyMeters: 10,
      batteryLevel: 90,
      connectionType: ConnectionType.MOBILE_DATA,
      provider: 'fused',
      recordedAt: now.toISOString(),
      clientEventId: 'evt-1',
    });

    expect(point.latitude).toBe(-25.9692);
    expect(point.isStale).toBe(false);
    expect(locationsGateway.emitDeviceOnline).toHaveBeenCalledTimes(1);
    expect(locationsGateway.emitLocationUpdated).toHaveBeenCalledWith(
      'owner-1',
      expect.objectContaining({ id: 'loc-1' }),
    );
  });

  it('rejects location submission when trackingConsent is false', async () => {
    devicesRepository.findById.mockResolvedValue({
      ...activeDevice,
      trackingConsent: false,
    });

    await expect(
      locationsService.submitLocation(authDevice, {
        latitude: -25.9692,
        longitude: 32.5732,
        accuracyMeters: 10,
        connectionType: ConnectionType.WIFI,
        provider: 'fused',
        recordedAt: new Date().toISOString(),
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects location submission when device key version was revoked/rotated', async () => {
    deviceIdentityService.isKeyVersionActive.mockResolvedValue(false);

    await expect(
      locationsService.submitLocation(authDevice, {
        latitude: -25.9692,
        longitude: 32.5732,
        accuracyMeters: 10,
        connectionType: ConnectionType.WIFI,
        provider: 'fused',
        recordedAt: new Date().toISOString(),
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('enforces minimum submission interval outside recovery mode', async () => {
    locationsRepository.findLatestByDeviceId.mockResolvedValue({
      id: 'loc-prev',
      deviceId: 'device-1',
      recordedAt: new Date(),
      receivedAt: new Date(),
    } as DeviceLocationEntity);

    await expect(
      locationsService.submitLocation(authDevice, {
        latitude: -25.9692,
        longitude: 32.5732,
        accuracyMeters: 10,
        connectionType: ConnectionType.WIFI,
        provider: 'fused',
        recordedAt: new Date().toISOString(),
      }),
    ).rejects.toThrow(HttpException);
  });

  it('returns hasLocation=false without inventing coordinates when none exist', async () => {
    const latest = await locationsService.getLatestLocation(owner, 'device-1');
    expect(latest.hasLocation).toBe(false);
    expect(latest.location).toBeNull();
  });

  it('updates GPS/permission outage status without inventing coordinates', async () => {
    const status = await locationsService.updateLocationStatus(authDevice, {
      foregroundPermissionGranted: true,
      backgroundPermissionGranted: false,
      gpsEnabled: false,
      connectionType: ConnectionType.WIFI,
    });

    expect(status.gpsEnabled).toBe(false);
    expect(status.lastLocationRecordedAt).toBeNull();
    expect(devicesRepository.recordEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'DEVICE_LOCATION_PERMISSION_CHANGED',
      }),
    );
    expect(locationsGateway.emitPermissionChanged).toHaveBeenCalledTimes(1);
  });

  it('allows authenticated device owner web/iOS GPS check-in and records audit event', async () => {
    const now = new Date();
    locationsRepository.createLocation.mockResolvedValue({
      id: 'loc-checkin-1',
      deviceId: 'device-1',
      clientEventId: null,
      latitude: -25.965,
      longitude: 32.58,
      accuracyMeters: 15,
      altitudeMeters: null,
      speedMps: null,
      headingDegrees: null,
      batteryLevel: 76,
      connectionType: ConnectionType.WIFI,
      provider: 'apple-corelocation',
      notes: null,
      recordedAt: now,
      receivedAt: now,
    } as DeviceLocationEntity);

    const point = await locationsService.checkInLocation(
      owner,
      'device-1',
      {
        latitude: -25.965,
        longitude: 32.58,
        accuracyMeters: 15,
        batteryLevel: 76,
        connectionType: ConnectionType.WIFI,
        provider: 'apple-corelocation',
        recordedAt: now.toISOString(),
      },
      { ipAddress: '127.0.0.1', userAgent: 'Mozilla/5.0' },
    );

    expect(point.provider).toBe('apple-corelocation');
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DEVICE_WEB_GPS_CHECKIN' }),
    );
  });

  it('forbids web GPS check-in from a non-owner account', async () => {
    await expect(
      locationsService.checkInLocation(
        {
          sub: 'other-user',
          phoneNumber: '+258840000000',
          role: UserRole.OWNER,
          status: UserStatus.ACTIVE,
        },
        'device-1',
        {
          latitude: -25.965,
          longitude: 32.58,
          accuracyMeters: 15,
          connectionType: ConnectionType.WIFI,
        provider: 'browser-gps',
        recordedAt: new Date().toISOString(),
      },
      { ipAddress: '127.0.0.1', userAgent: 'jest' },
    ),
  ).rejects.toThrow(ForbiddenException);
});

  it('calibrates/updates and deletes location points with ownership enforcement and audit logging', async () => {
    const now = new Date();
    const existing = {
      id: 'loc-1',
      deviceId: 'device-1',
      clientEventId: null,
      latitude: -25.969,
      longitude: 32.573,
      accuracyMeters: 120,
      altitudeMeters: null,
      speedMps: null,
      headingDegrees: null,
      batteryLevel: 80,
      connectionType: ConnectionType.WIFI,
      provider: 'browser-network-triangulation',
      notes: null,
      recordedAt: now,
      receivedAt: now,
    } as DeviceLocationEntity;

    locationsRepository.findById.mockResolvedValue(existing);
    locationsRepository.updateLocation.mockResolvedValue({
      ...existing,
      latitude: -25.9685,
      longitude: 32.5745,
      accuracyMeters: 5,
      provider: 'manual-calibration',
      notes: 'Entrada exacta calibrada',
    });

    const updated = await locationsService.updateLocation(
      owner,
      'device-1',
      'loc-1',
      {
        latitude: -25.9685,
        longitude: 32.5745,
        accuracyMeters: 5,
        provider: 'manual-calibration',
        notes: 'Entrada exacta calibrada',
      },
      { ipAddress: '127.0.0.1', userAgent: 'jest' },
    );

    expect(updated.accuracyMeters).toBe(5);
    expect(updated.notes).toBe('Entrada exacta calibrada');
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DEVICE_LOCATION_UPDATED' }),
    );

    locationsRepository.deleteById.mockResolvedValue(true);
    const delRes = await locationsService.deleteLocation(
      owner,
      'device-1',
      'loc-1',
      { ipAddress: '127.0.0.1', userAgent: 'jest' },
    );
    expect(delRes.deleted).toBe(true);
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DEVICE_LOCATION_DELETED' }),
    );

    locationsRepository.deleteAllByDeviceId.mockResolvedValue(2);
    const clearRes = await locationsService.clearLocationHistory(
      owner,
      'device-1',
      { ipAddress: '127.0.0.1', userAgent: 'jest' },
    );
    expect(clearRes.deletedCount).toBe(2);
    expect(redisService.del).toHaveBeenCalledWith('mobiguard:loc:latest:device-1');
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DEVICE_LOCATIONS_CLEARED' }),
    );
  });

  it('syncs realtime Redis cache on submit and enforces ownership on SSE stream', async () => {
    const now = new Date();
    const latestPoint = {
      id: 'loc-live-1',
      deviceId: 'device-1',
      clientEventId: 'evt-live-1',
      latitude: -25.9692,
      longitude: 32.5732,
      accuracyMeters: 6,
      altitudeMeters: 42,
      speedMps: 4.5,
      headingDegrees: 90,
      batteryLevel: 85,
      connectionType: ConnectionType.MOBILE_DATA,
      provider: 'browser-gnss-live-watch',
      notes: null,
      recordedAt: now,
      receivedAt: now,
    } as DeviceLocationEntity;

    locationsRepository.createLocation.mockResolvedValue(latestPoint);
    await locationsService.submitLocation(authDevice, {
      latitude: -25.9692,
      longitude: 32.5732,
      accuracyMeters: 6,
      altitudeMeters: 42,
      speedMps: 4.5,
      headingDegrees: 90,
      batteryLevel: 85,
      connectionType: ConnectionType.MOBILE_DATA,
      provider: 'browser-gnss-live-watch',
      recordedAt: now.toISOString(),
      clientEventId: 'evt-live-1',
    });

    expect(redisService.setJson).toHaveBeenCalledWith(
      'mobiguard:loc:latest:device-1',
      expect.objectContaining({ id: 'loc-live-1', speedMps: 4.5 }),
      expect.any(Number),
    );

    const otherUser: AuthenticatedUser = {
      ...owner,
      sub: 'other-owner',
    };
    const deniedReq = new EventEmitter() as unknown as Request;
    const deniedRes = {
      status: jest.fn().mockReturnThis(),
      setHeader: jest.fn(),
      writeHead: jest.fn(),
      flushHeaders: jest.fn(),
      write: jest.fn(),
      end: jest.fn(),
    } as unknown as Response;

    await expect(
      locationsService.streamDeviceLocations(
        otherUser,
        'device-1',
        deniedReq,
        deniedRes,
      ),
    ).rejects.toThrow(ForbiddenException);

    locationsRepository.findLatestByDeviceId.mockResolvedValue(latestPoint);
    const req = new EventEmitter() as unknown as Request;
    const chunks: string[] = [];
    const res = {
      status: jest.fn().mockReturnThis(),
      setHeader: jest.fn(),
      writeHead: jest.fn(),
      flushHeaders: jest.fn(),
      writableEnded: false,
      destroyed: false,
      write: jest.fn((chunk: string) => {
        chunks.push(chunk);
        if (chunks.join('').includes('"speedMps":4.5')) {
          setImmediate(() => (req as unknown as EventEmitter).emit('close'));
        }
        return true;
      }),
      end: jest.fn(),
    } as unknown as Response;

    const fallbackClose = setTimeout(() => {
      (req as unknown as EventEmitter).emit('close');
    }, 500);
    try {
      await locationsService.streamDeviceLocations(owner, 'device-1', req, res);
    } finally {
      clearTimeout(fallbackClose);
    }

    const output = chunks.join('');
    expect(output).toContain('event: snapshot');
    expect(output).toContain('-25.9692');
    expect(output).toContain('"speedMps":4.5');
  });
});
