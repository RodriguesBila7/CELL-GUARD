import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DeviceBusinessStatus,
  DeviceConnectivityStatus,
  DeviceIdentifierType,
  DeviceKeyAlgorithm,
  DeviceKeyStatus,
} from '@mobiguard/shared-types';
import { DeviceIdentifierEntity } from '../entities/device-identifier.entity';
import { DeviceKeyEntity } from '../entities/device-key.entity';

export class DeviceIdentifierSummaryDto {
  @ApiProperty({ enum: DeviceIdentifierType })
  identifierType!: DeviceIdentifierType;

  @ApiProperty({ example: '***********4567' })
  maskedValue!: string;

  static fromEntity(
    entity: DeviceIdentifierEntity,
  ): DeviceIdentifierSummaryDto {
    return {
      identifierType: entity.identifierType,
      maskedValue: entity.maskedValue,
    };
  }
}

export class DeviceKeyResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  deviceId!: string;

  @ApiProperty({ example: 1 })
  keyVersion!: number;

  @ApiProperty({ enum: DeviceKeyAlgorithm })
  algorithm!: DeviceKeyAlgorithm;

  @ApiProperty()
  fingerprintSha256!: string;

  @ApiProperty({ enum: DeviceKeyStatus })
  status!: DeviceKeyStatus;

  @ApiPropertyOptional({ nullable: true })
  lastVerifiedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  revokedAt!: Date | null;

  @ApiProperty()
  createdAt!: Date;

  static fromEntity(entity: DeviceKeyEntity): DeviceKeyResponseDto {
    return {
      id: entity.id,
      deviceId: entity.deviceId,
      keyVersion: entity.keyVersion,
      algorithm: entity.algorithm,
      fingerprintSha256: entity.fingerprintSha256,
      status: entity.status,
      lastVerifiedAt: entity.lastVerifiedAt,
      revokedAt: entity.revokedAt,
      createdAt: entity.createdAt,
    };
  }
}

export class DeviceChallengeResponseDto {
  @ApiProperty({ format: 'uuid' })
  deviceId!: string;

  @ApiProperty({ example: 'MG-A1B2C3D4' })
  deviceCode!: string;

  @ApiProperty()
  nonce!: string;

  @ApiProperty()
  expiresAt!: Date;

  @ApiProperty({
    example: 'mobiguard:v1:<deviceCode>:<keyVersion>:<nonce>:<timestamp>',
  })
  challengeFormat!: string;
}

export class DeviceVerificationResponseDto {
  @ApiProperty({ example: true })
  verified!: boolean;

  @ApiProperty({ format: 'uuid' })
  deviceId!: string;

  @ApiProperty({ example: 'MG-A1B2C3D4' })
  deviceCode!: string;

  @ApiProperty({ example: 1 })
  keyVersion!: number;

  @ApiProperty({ enum: DeviceBusinessStatus })
  businessStatus!: DeviceBusinessStatus;

  @ApiProperty({ enum: DeviceConnectivityStatus })
  connectivityStatus!: DeviceConnectivityStatus;

  @ApiProperty()
  deviceAccessToken!: string;

  @ApiProperty({ example: 'Bearer' })
  tokenType!: 'Bearer';

  @ApiProperty({ example: 3600 })
  expiresInSeconds!: number;
}
