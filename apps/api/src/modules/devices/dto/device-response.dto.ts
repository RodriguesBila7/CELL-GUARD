import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DeviceBusinessStatus,
  DeviceConnectivityStatus,
  DevicePlatform,
  EnrollmentStatus,
  EnrollmentType,
  findCatalogModel,
} from '@mobiguard/shared-types';
import {
  DeviceIdentifierSummaryDto,
  DeviceKeyResponseDto,
} from '../../device-identity/dto/device-identity-response.dto';
import { DeviceEnrollmentEntity } from '../../device-identity/entities/device-enrollment.entity';
import { DeviceEventEntity } from '../entities/device-event.entity';
import { DeviceEntity } from '../entities/device.entity';

export class DeviceEnrollmentSummaryDto {
  @ApiProperty({ enum: EnrollmentType })
  enrollmentType!: EnrollmentType;

  @ApiProperty({ enum: EnrollmentStatus })
  status!: EnrollmentStatus;

  @ApiPropertyOptional({ nullable: true })
  enrolledAt!: Date | null;

  static fromEntity(
    entity: DeviceEnrollmentEntity,
  ): DeviceEnrollmentSummaryDto {
    return {
      enrollmentType: entity.enrollmentType,
      status: entity.status,
      enrolledAt: entity.enrolledAt,
    };
  }
}

export class DeviceResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'MG-A1B2C3D4' })
  deviceCode!: string;

  @ApiProperty({ format: 'uuid' })
  ownerUserId!: string;

  @ApiPropertyOptional({ nullable: true })
  nickname!: string | null;

  @ApiProperty({ example: 'Samsung' })
  brand!: string;

  @ApiProperty({ example: 'Galaxy A55' })
  model!: string;

  @ApiProperty({ enum: DevicePlatform })
  platform!: DevicePlatform;

  @ApiPropertyOptional({ nullable: true })
  osVersion!: string | null;

  @ApiPropertyOptional({ nullable: true, example: '5G' })
  networkGeneration!: string | null;

  @ApiPropertyOptional({ nullable: true })
  appVersion!: string | null;

  @ApiProperty({ enum: DeviceBusinessStatus })
  businessStatus!: DeviceBusinessStatus;

  @ApiProperty({ enum: DeviceConnectivityStatus })
  connectivityStatus!: DeviceConnectivityStatus;

  @ApiProperty({ enum: EnrollmentType })
  enrollmentType!: EnrollmentType;

  @ApiProperty()
  trackingConsent!: boolean;

  @ApiPropertyOptional({ nullable: true })
  trackingConsentAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  lastSeenAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  unlinkedAt!: Date | null;

  @ApiProperty({ type: [DeviceIdentifierSummaryDto] })
  identifiers!: DeviceIdentifierSummaryDto[];

  @ApiPropertyOptional({ type: DeviceKeyResponseDto, nullable: true })
  activeKey!: DeviceKeyResponseDto | null;

  @ApiPropertyOptional({ type: DeviceEnrollmentSummaryDto, nullable: true })
  enrollment!: DeviceEnrollmentSummaryDto | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;

  static fromEntity(
    entity: DeviceEntity,
    identity: {
      identifiers: DeviceIdentifierSummaryDto[];
      activeKey: DeviceKeyResponseDto | null;
      enrollment: DeviceEnrollmentEntity | null;
    },
  ): DeviceResponseDto {
    return {
      id: entity.id,
      deviceCode: entity.deviceCode,
      ownerUserId: entity.ownerUserId,
      nickname: entity.nickname,
      brand: entity.brand,
      model: entity.model,
      platform: entity.platform,
      osVersion: entity.osVersion,
      networkGeneration:
        entity.networkGeneration ??
        findCatalogModel(entity.platform, entity.brand, entity.model)
          ?.network ??
        null,
      appVersion: entity.appVersion,
      businessStatus: entity.businessStatus,
      connectivityStatus: entity.connectivityStatus,
      enrollmentType: entity.enrollmentType,
      trackingConsent: entity.trackingConsent,
      trackingConsentAt: entity.trackingConsentAt,
      lastSeenAt: entity.lastSeenAt,
      unlinkedAt: entity.unlinkedAt,
      identifiers: identity.identifiers,
      activeKey: identity.activeKey,
      enrollment: identity.enrollment
        ? DeviceEnrollmentSummaryDto.fromEntity(identity.enrollment)
        : null,
      createdAt: entity.createdAt,
      updatedAt: entity.updatedAt,
    };
  }
}

export class PaginatedDevicesResponseDto {
  @ApiProperty({ type: [DeviceResponseDto] })
  items!: DeviceResponseDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  limit!: number;
}

export class DeviceEventResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  deviceId!: string;

  @ApiProperty({ example: 'DEVICE_REGISTERED' })
  eventType!: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  actorUserId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  payload!: Record<string, unknown> | null;

  @ApiProperty()
  createdAt!: Date;

  static fromEntity(entity: DeviceEventEntity): DeviceEventResponseDto {
    return {
      id: entity.id,
      deviceId: entity.deviceId,
      eventType: entity.eventType,
      actorUserId: entity.actorUserId,
      payload: entity.payload,
      createdAt: entity.createdAt,
    };
  }
}

export class PaginatedDeviceEventsResponseDto {
  @ApiProperty({ type: [DeviceEventResponseDto] })
  items!: DeviceEventResponseDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  limit!: number;
}
