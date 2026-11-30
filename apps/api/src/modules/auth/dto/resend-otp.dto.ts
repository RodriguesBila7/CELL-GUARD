import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { OtpPurpose } from '../entities/phone-verification.entity';

export class ResendOtpDto {
  @ApiProperty({ example: '+258841234567' })
  @IsString()
  @MinLength(8)
  @MaxLength(32)
  phoneNumber!: string;

  @ApiPropertyOptional({
    enum: OtpPurpose,
    default: OtpPurpose.PHONE_VERIFICATION,
  })
  @IsOptional()
  @IsEnum(OtpPurpose)
  purpose: OtpPurpose = OtpPurpose.PHONE_VERIFICATION;
}
