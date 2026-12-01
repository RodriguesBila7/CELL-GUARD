import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { UserStatus } from '@mobiguard/shared-types';
import {
  AccessTokenPayload,
  AuthenticatedUser,
} from '../interfaces/authenticated-user.interface';
import { AuthConfigService } from '../services/auth-config.service';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly authConfig: AuthConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();
    const token = this.extractBearerToken(request);

    if (!token) {
      throw new UnauthorizedException('Missing bearer access token');
    }

    try {
      const payload = await this.jwtService.verifyAsync<AccessTokenPayload>(
        token,
        { secret: this.authConfig.accessSecret },
      );

      if (payload.tokenType !== 'access') {
        throw new UnauthorizedException('Invalid token type');
      }

      if (payload.status !== UserStatus.ACTIVE) {
        throw new UnauthorizedException('Account is not active');
      }

      request.user = {
        sub: payload.sub,
        phoneNumber: payload.phoneNumber,
        role: payload.role,
        status: payload.status,
      };
      return true;
    } catch (err) {
      if (err instanceof UnauthorizedException) {
        throw err;
      }
      throw new UnauthorizedException('Invalid or expired access token');
    }
  }

  private extractBearerToken(request: Request): string | null {
    const authHeader = request.headers.authorization;
    if (!authHeader) {
      return null;
    }
    const [scheme, token] = authHeader.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      return null;
    }
    return token.trim();
  }
}
