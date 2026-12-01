import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { AuthConfigService } from '../../auth/services/auth-config.service';

export interface AuthenticatedDevice {
  deviceId: string;
  deviceCode: string;
  ownerUserId: string;
  keyVersion: number;
}

interface DeviceTokenPayload {
  sub: string;
  deviceCode: string;
  ownerUserId: string;
  keyVersion: number;
  tokenType: string;
}

export const CurrentDevice = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedDevice => {
    const request = ctx
      .switchToHttp()
      .getRequest<{ device: AuthenticatedDevice }>();
    return request.device;
  },
);

@Injectable()
export class DeviceAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly authConfig: AuthConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { device?: AuthenticatedDevice }>();
    const authHeader = request.headers.authorization;
    if (!authHeader) {
      throw new UnauthorizedException('Missing device bearer token');
    }

    const [scheme, token] = authHeader.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      throw new UnauthorizedException('Invalid authorization header');
    }

    try {
      const payload = await this.jwtService.verifyAsync<DeviceTokenPayload>(
        token.trim(),
        { secret: this.authConfig.accessSecret },
      );

      if (payload.tokenType !== 'device' || !payload.sub) {
        throw new UnauthorizedException('Invalid device token type');
      }

      request.device = {
        deviceId: payload.sub,
        deviceCode: payload.deviceCode,
        ownerUserId: payload.ownerUserId,
        keyVersion: payload.keyVersion,
      };
      return true;
    } catch (err) {
      if (err instanceof UnauthorizedException) {
        throw err;
      }
      throw new UnauthorizedException('Invalid or expired device token');
    }
  }
}
