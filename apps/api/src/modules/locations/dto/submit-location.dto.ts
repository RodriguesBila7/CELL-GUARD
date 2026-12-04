import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ConnectionType, TrackingProfile } from '@mobiguard/shared-types';

export class SubmitLocationDto {
  @ApiProperty({ example: -25.9692, minimum: -90, maximum: 90 })
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  @ApiProperty({ example: 32.5732, minimum: -180, maximum: 180 })
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;

  @ApiProperty({ example: 12.5, minimum: 0, maximum: 100000 })
  @IsNumber()
  @Min(0)
  @Max(100000)
  accuracyMeters!: number;

  @ApiPropertyOptional({ example: 42.3 })
  @IsOptional()
  @IsNumber()
  @Min(-1000)
  @Max(100000)
  altitudeMeters?: number;

  @ApiPropertyOptional({ example: 1.4 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(500)
  speedMps?: number;

  @ApiPropertyOptional({ example: 180 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(360)
  headingDegrees?: number;

  @ApiPropertyOptional({ example: 84, minimum: 0, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  batteryLevel?: number;

  @ApiPropertyOptional({ enum: ConnectionType, default: ConnectionType.OTHER })
  @IsOptional()
  @IsEnum(ConnectionType)
  connectionType: ConnectionType = ConnectionType.OTHER;

  @ApiPropertyOptional({ example: 'fused', default: 'fused' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  provider = 'fused';

  @ApiProperty({ example: '2026-11-30T17:20:00.000Z' })
  @IsISO8601()
  recordedAt!: string;

  @ApiPropertyOptional({
    description: 'Idempotency key generated on the device for offline queue retries',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  clientEventId?: string;

  @ApiPropertyOptional({
    description: 'Optional operator or device calibration note',
    example: 'Recepção / Entrada principal',
  })
  @IsOptional()
  @IsString()
  @MaxLength(280)
  notes?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  foregroundPermissionGranted?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  backgroundPermissionGranted?: boolean;
}

export class UpdateLocationStatusDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  foregroundPermissionGranted!: boolean;

  @ApiProperty({ example: false })
  @IsBoolean()
  backgroundPermissionGranted!: boolean;

  @ApiProperty({ example: false })
  @IsBoolean()
  gpsEnabled!: boolean;

  @ApiPropertyOptional({ enum: ConnectionType })
  @IsOptional()
  @IsEnum(ConnectionType)
  connectionType?: ConnectionType;

  @ApiPropertyOptional({ enum: TrackingProfile })
  @IsOptional()
  @IsEnum(TrackingProfile)
  trackingProfile?: TrackingProfile;

  @ApiPropertyOptional({ example: '2026-11-30T17:20:00.000Z' })
  @IsOptional()
  @IsISO8601()
  recordedAt?: string;
}
