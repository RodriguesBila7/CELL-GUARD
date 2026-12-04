import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ConnectionType,
  DeviceBusinessStatus,
  DeviceConnectivityStatus,
  TrackingProfile,
} from '@mobiguard/shared-types';
import { DeviceLocationEntity } from '../entities/device-location.entity';

export class LocationPointDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  deviceId!: string;

  @ApiPropertyOptional({ nullable: true })
  clientEventId!: string | null;

  @ApiProperty({ example: -25.9692 })
  latitude!: number;

  @ApiProperty({ example: 32.5732 })
  longitude!: number;

  @ApiProperty({ example: 12.5 })
  accuracyMeters!: number;

  @ApiPropertyOptional({ nullable: true })
  altitudeMeters!: number | null;

  @ApiPropertyOptional({ nullable: true })
  speedMps!: number | null;

  @ApiPropertyOptional({ nullable: true })
  headingDegrees!: number | null;

  @ApiPropertyOptional({ nullable: true })
  batteryLevel!: number | null;

  @ApiProperty({ enum: ConnectionType })
  connectionType!: ConnectionType;

  @ApiProperty({ example: 'fused' })
  provider!: string;

  @ApiPropertyOptional({ nullable: true })
  notes!: string | null;

  @ApiProperty()
  recordedAt!: Date;

  @ApiProperty()
  receivedAt!: Date;

  @ApiProperty({ example: 14 })
  ageSeconds!: number;

  @ApiProperty({ example: false })
  isStale!: boolean;

  static fromEntity(
    entity: DeviceLocationEntity,
    staleAfterSeconds: number,
  ): LocationPointDto {
    const ageSeconds = Math.max(
      0,
      Math.floor((Date.now() - entity.recordedAt.getTime()) / 1000),
    );
    return {
      id: entity.id,
      deviceId: entity.deviceId,
      clientEventId: entity.clientEventId,
      latitude: entity.latitude,
      longitude: entity.longitude,
      accuracyMeters: entity.accuracyMeters,
      altitudeMeters: entity.altitudeMeters,
      speedMps: entity.speedMps,
      headingDegrees: entity.headingDegrees,
      batteryLevel: entity.batteryLevel,
      connectionType: entity.connectionType,
      provider: entity.provider,
      notes: entity.notes ?? null,
      recordedAt: entity.recordedAt,
      receivedAt: entity.receivedAt,
      ageSeconds,
      isStale: ageSeconds > staleAfterSeconds,
    };
  }
}

export class LatestLocationResponseDto {
  @ApiProperty({ format: 'uuid' })
  deviceId!: string;

  @ApiProperty({ example: 'MG-A1B2C3D4' })
  deviceCode!: string;

  @ApiProperty({ enum: DeviceBusinessStatus })
  businessStatus!: DeviceBusinessStatus;

  @ApiProperty({ enum: DeviceConnectivityStatus })
  connectivityStatus!: DeviceConnectivityStatus;

  @ApiProperty()
  trackingConsent!: boolean;

  @ApiProperty()
  hasLocation!: boolean;

  @ApiPropertyOptional({ type: LocationPointDto, nullable: true })
  location!: LocationPointDto | null;
}

export class PaginatedLocationHistoryDto {
  @ApiProperty({ type: [LocationPointDto] })
  items!: LocationPointDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  limit!: number;
}

export class LocationStatusResponseDto {
  @ApiProperty({ format: 'uuid' })
  deviceId!: string;

  @ApiProperty({ example: 'MG-A1B2C3D4' })
  deviceCode!: string;

  @ApiProperty({ enum: DeviceBusinessStatus })
  businessStatus!: DeviceBusinessStatus;

  @ApiProperty({ enum: DeviceConnectivityStatus })
  connectivityStatus!: DeviceConnectivityStatus;

  @ApiProperty()
  trackingConsent!: boolean;

  @ApiProperty()
  foregroundPermissionGranted!: boolean;

  @ApiProperty()
  backgroundPermissionGranted!: boolean;

  @ApiProperty()
  gpsEnabled!: boolean;

  @ApiPropertyOptional({ enum: ConnectionType, nullable: true })
  connectionType!: ConnectionType | null;

  @ApiProperty({ enum: TrackingProfile })
  trackingProfile!: TrackingProfile;

  @ApiPropertyOptional({ nullable: true })
  lastSeenAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  lastStatusAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  lastLocationRecordedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  lastLocationAgeSeconds!: number | null;

  @ApiProperty()
  isLocationStale!: boolean;
}

export class DeleteLocationResponseDto {
  @ApiProperty()
  deleted!: boolean;

  @ApiProperty({ format: 'uuid' })
  locationId!: string;
}

export class ClearLocationsResponseDto {
  @ApiProperty()
  deletedCount!: number;
}
