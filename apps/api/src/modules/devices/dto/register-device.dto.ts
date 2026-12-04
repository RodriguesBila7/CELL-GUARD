import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  DeviceKeyAlgorithm,
  DevicePlatform,
  EnrollmentType,
} from '@mobiguard/shared-types';

export class RegisterDeviceDto {
  @ApiProperty({ example: 'Samsung' })
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(60)
  brand!: string;

  @ApiProperty({ example: 'Galaxy A55' })
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(80)
  model!: string;

  @ApiPropertyOptional({
    enum: DevicePlatform,
    default: DevicePlatform.ANDROID,
  })
  @IsOptional()
  @IsEnum(DevicePlatform)
  platform: DevicePlatform = DevicePlatform.ANDROID;

  @ApiPropertyOptional({ example: 'Telemóvel Principal' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  nickname?: string;

  @ApiPropertyOptional({ example: 'Android 14' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  osVersion?: string;

  @ApiPropertyOptional({ enum: ['4G', '5G', '4G/5G'], example: '5G' })
  @IsOptional()
  @IsIn(['4G', '5G', '4G/5G'])
  networkGeneration?: string;

  @ApiPropertyOptional({ example: '1.0.0' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  appVersion?: string;

  @ApiPropertyOptional({
    enum: EnrollmentType,
    default: EnrollmentType.CONSUMER,
  })
  @IsOptional()
  @IsEnum(EnrollmentType)
  enrollmentType: EnrollmentType = EnrollmentType.CONSUMER;

  @ApiPropertyOptional({
    description: 'Enterprise MDM/Zero-touch reference when applicable',
  })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  enterpriseReference?: string;

  @ApiProperty({
    description: 'Explicit informed user consent for authorized tracking',
    example: true,
  })
  @IsBoolean()
  trackingConsent!: boolean;

  @ApiPropertyOptional({
    description:
      'Optional 15-digit IMEI when legitimately accessible (omit or send RESTRICTED on modern Android)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  imei?: string;

  @ApiPropertyOptional({
    description: 'Optional hardware serial number when accessible',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  serialNumber?: string;

  @ApiPropertyOptional({
    description: 'Optional initial SPKI PEM public key from Android Keystore',
  })
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  publicKeyPem?: string;

  @ApiPropertyOptional({
    enum: DeviceKeyAlgorithm,
    default: DeviceKeyAlgorithm.ECDSA_P256,
  })
  @IsOptional()
  @IsEnum(DeviceKeyAlgorithm)
  keyAlgorithm: DeviceKeyAlgorithm = DeviceKeyAlgorithm.ECDSA_P256;
}
