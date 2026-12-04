import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import { ConnectionType, TrackingProfile } from '@mobiguard/shared-types';
import { DeviceLocationEntity } from './entities/device-location.entity';
import { LocationPermissionEntity } from './entities/location-permission.entity';

export interface CreateLocationInput {
  deviceId: string;
  clientEventId: string | null;
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  altitudeMeters: number | null;
  speedMps: number | null;
  headingDegrees: number | null;
  batteryLevel: number | null;
  connectionType: ConnectionType;
  provider: string;
  notes: string | null;
  recordedAt: Date;
}

export interface UpsertLocationStatusInput {
  deviceId: string;
  consentGranted: boolean;
  foregroundPermissionGranted: boolean;
  backgroundPermissionGranted: boolean;
  gpsEnabled: boolean;
  connectionType: ConnectionType | null;
  trackingProfile?: TrackingProfile;
  lastStatusAt: Date;
}

@Injectable()
export class LocationsRepository {
  constructor(
    @InjectRepository(DeviceLocationEntity)
    private readonly locationRepo: Repository<DeviceLocationEntity>,
    @InjectRepository(LocationPermissionEntity)
    private readonly permissionRepo: Repository<LocationPermissionEntity>,
  ) {}

  findByClientEventId(
    deviceId: string,
    clientEventId: string,
  ): Promise<DeviceLocationEntity | null> {
    return this.locationRepo.findOne({ where: { deviceId, clientEventId } });
  }

  async createLocation(
    input: CreateLocationInput,
  ): Promise<DeviceLocationEntity> {
    const entity = this.locationRepo.create(input);
    return this.locationRepo.save(entity);
  }

  findLatestByDeviceId(deviceId: string): Promise<DeviceLocationEntity | null> {
    return this.locationRepo.findOne({
      where: { deviceId },
      order: { recordedAt: 'DESC', receivedAt: 'DESC' },
    });
  }

  async findHistory(params: {
    deviceId: string;
    from?: Date;
    to?: Date;
    page: number;
    limit: number;
  }): Promise<{ items: DeviceLocationEntity[]; total: number }> {
    const where: Record<string, unknown> = { deviceId: params.deviceId };
    if (params.from && params.to) {
      where.recordedAt = Between(params.from, params.to);
    } else if (params.from) {
      where.recordedAt = MoreThanOrEqual(params.from);
    } else if (params.to) {
      where.recordedAt = LessThanOrEqual(params.to);
    }

    const [items, total] = await this.locationRepo.findAndCount({
      where,
      order: { recordedAt: 'DESC', receivedAt: 'DESC' },
      skip: (params.page - 1) * params.limit,
      take: params.limit,
    });
    return { items, total };
  }

  findById(
    deviceId: string,
    locationId: string,
  ): Promise<DeviceLocationEntity | null> {
    return this.locationRepo.findOne({
      where: { id: locationId, deviceId },
    });
  }

  async updateLocation(
    deviceId: string,
    locationId: string,
    updates: Partial<
      Pick<
        DeviceLocationEntity,
        | 'latitude'
        | 'longitude'
        | 'accuracyMeters'
        | 'altitudeMeters'
        | 'connectionType'
        | 'provider'
        | 'notes'
        | 'recordedAt'
      >
    >,
  ): Promise<DeviceLocationEntity | null> {
    const existing = await this.findById(deviceId, locationId);
    if (!existing) {
      return null;
    }
    Object.assign(existing, updates);
    return this.locationRepo.save(existing);
  }

  async deleteById(deviceId: string, locationId: string): Promise<boolean> {
    const result = await this.locationRepo.delete({ id: locationId, deviceId });
    return (result.affected ?? 0) > 0;
  }

  async deleteAllByDeviceId(deviceId: string): Promise<number> {
    const result = await this.locationRepo.delete({ deviceId });
    return result.affected ?? 0;
  }

  findPermissionStatusByDeviceId(
    deviceId: string,
  ): Promise<LocationPermissionEntity | null> {
    return this.permissionRepo.findOne({ where: { deviceId } });
  }

  async upsertPermissionStatus(
    input: UpsertLocationStatusInput,
  ): Promise<LocationPermissionEntity> {
    const existing = await this.findPermissionStatusByDeviceId(input.deviceId);
    if (existing) {
      existing.consentGranted = input.consentGranted;
      existing.foregroundPermissionGranted = input.foregroundPermissionGranted;
      existing.backgroundPermissionGranted = input.backgroundPermissionGranted;
      existing.gpsEnabled = input.gpsEnabled;
      existing.connectionType = input.connectionType;
      if (input.trackingProfile) {
        existing.trackingProfile = input.trackingProfile;
      }
      existing.lastStatusAt = input.lastStatusAt;
      return this.permissionRepo.save(existing);
    }

    const created = this.permissionRepo.create({
      deviceId: input.deviceId,
      consentGranted: input.consentGranted,
      foregroundPermissionGranted: input.foregroundPermissionGranted,
      backgroundPermissionGranted: input.backgroundPermissionGranted,
      gpsEnabled: input.gpsEnabled,
      connectionType: input.connectionType,
      trackingProfile: input.trackingProfile ?? TrackingProfile.NORMAL,
      lastStatusAt: input.lastStatusAt,
    });
    return this.permissionRepo.save(created);
  }
}
