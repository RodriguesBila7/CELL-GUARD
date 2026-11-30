import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: '+258841234567' })
  @IsString()
  @MinLength(8)
  @MaxLength(32)
  phoneNumber!: string;

  @ApiProperty({ example: 'MobiGuard2026!' })
  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password!: string;
}
