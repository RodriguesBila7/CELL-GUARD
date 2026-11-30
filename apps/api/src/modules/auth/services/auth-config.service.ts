import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export function parseDurationToSeconds(
  duration: string,
  fallbackSeconds: number,
): number {
  const match = /^(\d+)([smhd])$/i.exec(duration.trim());
  if (!match) {
    const numeric = Number(duration);
    return Number.isFinite(numeric) && numeric > 0 ? numeric : fallbackSeconds;
  }

  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multiplier =
    unit === 's' ? 1 : unit === 'm' ? 60 : unit === 'h' ? 3600 : 86400;
  return value * multiplier;
}

@Injectable()
export class AuthConfigService {
  readonly accessSecret: string;
  readonly refreshSecret: string;
  readonly accessExpiresInSeconds: number;
  readonly refreshExpiresInSeconds: number;
  readonly otpExpiresInSeconds: number;

  constructor(configService: ConfigService) {
    const nodeEnv = configService.get<string>('NODE_ENV', 'development');
    const configuredAccess = configService.get<string>('JWT_ACCESS_SECRET', '');
    const configuredRefresh = configService.get<string>('JWT_REFRESH_SECRET', '');

    if (nodeEnv === 'production' && (!configuredAccess || !configuredRefresh)) {
      throw new Error(
        'JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be set in production.',
      );
    }

    // Generate ephemeral process-local secrets only outside production when unset.
    this.accessSecret =
      configuredAccess.length >= 16
        ? configuredAccess
        : randomBytes(32).toString('hex');
    this.refreshSecret =
      configuredRefresh.length >= 16
        ? configuredRefresh
        : randomBytes(32).toString('hex');

    this.accessExpiresInSeconds = parseDurationToSeconds(
      configService.get<string>('JWT_ACCESS_EXPIRES_IN', '15m'),
      900,
    );
    this.refreshExpiresInSeconds = parseDurationToSeconds(
      configService.get<string>('JWT_REFRESH_EXPIRES_IN', '7d'),
      604800,
    );
    this.otpExpiresInSeconds = configService.get<number>(
      'OTP_EXPIRES_IN_SECONDS',
      600,
    );
  }
}
