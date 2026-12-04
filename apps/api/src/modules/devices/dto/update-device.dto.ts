import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateDeviceDto {
  @ApiPropertyOptional({ example: 'Telemóvel Trabalho', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  nickname?: string | null;

  @ApiPropertyOptional({ example: 'Android 15' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  osVersion?: string;

  @ApiPropertyOptional({ example: '1.1.0' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  appVersion?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  trackingConsent?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  protectionEnabled?: boolean;

  @ApiPropertyOptional({
    description:
      'Optional 15-digit real GSMA IMEI when legitimately obtained by the owner (*#06#)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  imei?: string;

  @ApiPropertyOptional({
    description: 'Optional original manufacturer hardware serial number',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  serialNumber?: string;
}
