import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class RequestPasswordResetDto {
  @ApiProperty({ example: '+258841234567' })
  @IsString()
  @MinLength(8)
  @MaxLength(32)
  phoneNumber!: string;
}

export class ConfirmPasswordResetDto {
  @ApiProperty({ example: '+258841234567' })
  @IsString()
  @MinLength(8)
  @MaxLength(32)
  phoneNumber!: string;

  @ApiProperty({ example: '482910' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Reset code must be 6 digits' })
  code!: string;

  @ApiProperty({ example: 'NewStrongPass2026!' })
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, {
    message: 'Password must contain at least one letter and one number',
  })
  newPassword!: string;
}
