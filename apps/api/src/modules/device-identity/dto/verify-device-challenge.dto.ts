import { ApiProperty } from '@nestjs/swagger';
import {
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class VerifyDeviceChallengeDto {
  @ApiProperty({ example: 1, minimum: 1 })
  @IsInt()
  @Min(1)
  keyVersion!: number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  nonce!: string;

  @ApiProperty({ example: '2026-11-30T11:20:00.000Z' })
  @IsISO8601()
  timestamp!: string;

  @ApiProperty({ description: 'Base64-encoded SHA-256 signature over canonical payload' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2048)
  signature!: string;
}
