import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthRepository } from './auth.repository';
import { AuthService } from './auth.service';
import { PhoneVerificationEntity } from './entities/phone-verification.entity';
import { RefreshTokenEntity } from './entities/refresh-token.entity';
import {
  LoggingOtpDispatcher,
  OTP_DISPATCHER,
} from './services/otp-dispatcher.service';
import { PasswordHasherService } from './services/password-hasher.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([RefreshTokenEntity, PhoneVerificationEntity]),
    UsersModule,
  ],
  controllers: [AuthController],
  providers: [
    AuthRepository,
    PasswordHasherService,
    LoggingOtpDispatcher,
    {
      provide: OTP_DISPATCHER,
      useExisting: LoggingOtpDispatcher,
    },
    AuthService,
  ],
  exports: [AuthService, PasswordHasherService],
})
export class AuthModule {}
