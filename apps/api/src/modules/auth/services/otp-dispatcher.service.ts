import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { StructuredLoggerService } from '../../../common/logging/structured-logger.service';
import { OtpPurpose } from '../entities/phone-verification.entity';

export const OTP_DISPATCHER = Symbol('OTP_DISPATCHER');

export interface OtpDispatchPayload {
  phoneNumber: string;
  code: string;
  purpose: OtpPurpose;
  expiresInSeconds: number;
}

export interface OtpDispatcher {
  sendOtp(payload: OtpDispatchPayload): Promise<void>;
}

@Injectable()
export class LoggingOtpDispatcher implements OtpDispatcher {
  constructor(
    private readonly configService: ConfigService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async sendOtp(payload: OtpDispatchPayload): Promise<void> {
    const nodeEnv = this.configService.get<string>('NODE_ENV', 'development');
    const configuredMode = this.configService.get<string>('OTP_DELIVERY_MODE');
    const deliveryMode =
      configuredMode ?? (nodeEnv === 'production' ? 'sms' : 'log');
    const maskedPhone = `${payload.phoneNumber.slice(0, 5)}***${payload.phoneNumber.slice(-3)}`;

    if (deliveryMode !== 'log') {
      throw new Error(
        'Production SMS provider not configured. Integrate an SMS gateway before enabling production OTP delivery.',
      );
    }

    // Only log OTP codes when OTP logging is active (non-production or explicit staging opt-in).
    this.logger.log('Dispatched verification OTP (log mode)', 'OtpDispatcher', {
      phone: maskedPhone,
      purpose: payload.purpose,
      expiresInSeconds: payload.expiresInSeconds,
      devCode: payload.code,
    });
  }
}
