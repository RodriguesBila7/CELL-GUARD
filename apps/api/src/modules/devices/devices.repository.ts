import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import {
  DeviceBusinessStatus,
  DeviceConnectivityStatus,
  DevicePlatform,
  EnrollmentType,
} from '@mobiguard/shared-types';
import { DeviceEventEntity } from './entities/device-event.entity';
import { DeviceEntity } from './entities/device.entity';

export interface CreateDeviceInput {
  deviceCode: string;
  ownerUserId: string;
  nickname: string | null;
  brand: string;
  model: string;
  platform: DevicePlatform;
  osVersion: string | null;
  networkGeneration?: string | null;
  appVersion: string | null;
  businessStatus: DeviceBusinessStatus;
  connectivityStatus: DeviceConnectivityStatus;
  enrollmentType: EnrollmentType;
  trackingConsent: boolean;
  trackingConsentAt: Date | null;
}

export interface ListDevicesFilter {
  ownerUserId?: string;
  businessStatus?: DeviceBusinessStatus;
  connectivityStatus?: DeviceConnectivityStatus;
  includeUnlinked?: boolean;
  page: number;
  limit: number;
}

export interface CreateDeviceEventInput {
  deviceId: string;
  eventType: string;
  actorUserId?: string | null;
  payload?: Record<string, unknown> | null;
}

@Injectable()
export class DevicesRepository {
  constructor(
    @InjectRepository(DeviceEntity)
    private readonly deviceRepo: Repository<DeviceEntity>,
    @InjectRepository(DeviceEventEntity)
    private readonly eventRepo: Repository<DeviceEventEntity>,
  ) {}

  findById(id: string): Promise<DeviceEntity | null> {
    return this.deviceRepo.findOne({ where: { id } });
  }

  findByDeviceCode(deviceCode: string): Promise<DeviceEntity | null> {
    return this.deviceRepo.findOne({ where: { deviceCode } });
  }

  async createAndSave(input: CreateDeviceInput): Promise<DeviceEntity> {
    const entity = this.deviceRepo.create(input);
    return this.deviceRepo.save(entity);
  }

  async updateDevice(
    id: string,
    updates: Partial<
      Pick<
        DeviceEntity,
        | 'nickname'
        | 'osVersion'
        | 'appVersion'
        | 'businessStatus'
        | 'connectivityStatus'
        | 'trackingConsent'
        | 'trackingConsentAt'
        | 'lastSeenAt'
        | 'unlinkedAt'
      >
    >,
  ): Promise<DeviceEntity | null> {
    await this.deviceRepo.update({ id }, updates);
    return this.findById(id);
  }

  async findPaginated(
    filter: ListDevicesFilter,
  ): Promise<{ items: DeviceEntity[]; total: number }> {
    const where: Record<string, unknown> = {};
    if (filter.ownerUserId) {
      where.ownerUserId = filter.ownerUserId;
    }
    if (filter.businessStatus) {
      where.businessStatus = filter.businessStatus;
    } else if (!filter.includeUnlinked) {
      where.businessStatus = Not(DeviceBusinessStatus.UNLINKED);
    }
    if (filter.connectivityStatus) {
      where.connectivityStatus = filter.connectivityStatus;
    }

    const [items, total] = await this.deviceRepo.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (filter.page - 1) * filter.limit,
      take: filter.limit,
    });
    return { items, total };
  }

  async recordEvent(input: CreateDeviceEventInput): Promise<DeviceEventEntity> {
    const entity = this.eventRepo.create({
      deviceId: input.deviceId,
      eventType: input.eventType,
      actorUserId: input.actorUserId ?? null,
      payload: input.payload ?? null,
    });
    return this.eventRepo.save(entity);
  }

  async findEventsByDeviceId(
    deviceId: string,
    page: number,
    limit: number,
  ): Promise<{ items: DeviceEventEntity[]; total: number }> {
    const [items, total] = await this.eventRepo.findAndCount({
      where: { deviceId },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { items, total };
  }
}
