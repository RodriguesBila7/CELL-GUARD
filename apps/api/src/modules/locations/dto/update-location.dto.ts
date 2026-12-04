import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ConnectionType } from '@mobiguard/shared-types';

export class UpdateLocationDto {
  @ApiPropertyOptional({ example: -25.9692, minimum: -90, maximum: 90 })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ example: 32.5732, minimum: -180, maximum: 180 })
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiPropertyOptional({ example: 5, minimum: 0, maximum: 100000 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100000)
  accuracyMeters?: number;

  @ApiPropertyOptional({ example: 42.3, nullable: true })
  @IsOptional()
  @IsNumber()
  @Min(-1000)
  @Max(100000)
  altitudeMeters?: number | null;

  @ApiPropertyOptional({ enum: ConnectionType })
  @IsOptional()
  @IsEnum(ConnectionType)
  connectionType?: ConnectionType;

  @ApiPropertyOptional({ example: 'manual-calibration' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  provider?: string;

  @ApiPropertyOptional({
    example: 'Portão principal / ponto calibrado no mapa',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(280)
  notes?: string | null;

  @ApiPropertyOptional({ example: '2026-12-04T15:30:00.000Z' })
  @IsOptional()
  @IsISO8601()
  recordedAt?: string;
}
