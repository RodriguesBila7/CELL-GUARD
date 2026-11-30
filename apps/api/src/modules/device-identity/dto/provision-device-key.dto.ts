import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { DeviceKeyAlgorithm } from '@mobiguard/shared-types';

export class ProvisionDeviceKeyDto {
  @ApiProperty({
    enum: DeviceKeyAlgorithm,
    default: DeviceKeyAlgorithm.ECDSA_P256,
  })
  @IsEnum(DeviceKeyAlgorithm)
  algorithm: DeviceKeyAlgorithm = DeviceKeyAlgorithm.ECDSA_P256;

  @ApiProperty({
    description: 'SPKI PEM public key generated inside Android Keystore',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  publicKeyPem!: string;
}
