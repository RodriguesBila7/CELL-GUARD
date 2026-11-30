import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class VerifyPhoneDto {
  @ApiProperty({ example: '+258841234567' })
  @IsString()
  @MinLength(8)
  @MaxLength(32)
  phoneNumber!: string;

  @ApiProperty({ example: '482910' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Verification code must be 6 digits' })
  code!: string;
}
