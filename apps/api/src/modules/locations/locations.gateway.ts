import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { UserStatus } from '@mobiguard/shared-types';
import { Server, Socket } from 'socket.io';
import { StructuredLoggerService } from '../../common/logging/structured-logger.service';
import {
  AccessTokenPayload,
  AuthenticatedUser,
} from '../auth/interfaces/authenticated-user.interface';
import { AuthConfigService } from '../auth/services/auth-config.service';
import { DevicesRepository } from '../devices/devices.repository';
import { DeviceAccessPolicy } from '../devices/policies/device-access.policy';
import { LocationPointDto } from './dto/location-response.dto';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@WebSocketGateway({
  namespace: '/ws',
  cors: {
    origin: true,
    credentials: true,
  },
})
export class LocationsGateway implements OnGatewayConnection {
  @WebSocketServer()
  server?: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly authConfig: AuthConfigService,
    private readonly devicesRepository: DevicesRepository,
    private readonly deviceAccessPolicy: DeviceAccessPolicy,
    private readonly logger: StructuredLoggerService,
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    const token = this.extractToken(client);
    if (!token) {
      client.disconnect(true);
      return;
    }

    try {
      const payload = await this.jwtService.verifyAsync<AccessTokenPayload>(
        token,
        { secret: this.authConfig.accessSecret },
      );

      if (
        payload.tokenType !== 'access' ||
        payload.status !== UserStatus.ACTIVE
      ) {
        client.disconnect(true);
        return;
      }

      const user: AuthenticatedUser = {
        sub: payload.sub,
        phoneNumber: payload.phoneNumber,
        role: payload.role,
        status: payload.status,
      };
      client.data.user = user;
      await client.join(`user:${user.sub}`);
      if (this.deviceAccessPolicy.isSupportOrAdmin(user.role)) {
        await client.join('role:support');
      }
    } catch {
      client.disconnect(true);
    }
  }

  @SubscribeMessage('device:subscribe')
  async subscribeDevice(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { deviceId?: string },
  ): Promise<{ subscribed: boolean; deviceId?: string; error?: string }> {
    const user = client.data.user as AuthenticatedUser | undefined;
    const deviceId = payload?.deviceId;
    if (!user || !deviceId || !UUID_REGEX.test(deviceId)) {
      return { subscribed: false, error: 'Invalid subscription request' };
    }

    const device = await this.devicesRepository.findById(deviceId);
    if (!device) {
      return { subscribed: false, error: 'Device not found' };
    }

    try {
      this.deviceAccessPolicy.assertCanRead(user, device);
    } catch {
      return { subscribed: false, error: 'Forbidden' };
    }

    await client.join(`device:${device.id}`);
    return { subscribed: true, deviceId: device.id };
  }

  emitDeviceOnline(
    ownerUserId: string,
    payload: { deviceId: string; deviceCode: string; lastSeenAt: Date },
  ): void {
    this.emitToAuthorizedRooms(ownerUserId, payload.deviceId, 'device.online', payload);
  }

  emitLocationUpdated(ownerUserId: string, point: LocationPointDto): void {
    this.emitToAuthorizedRooms(
      ownerUserId,
      point.deviceId,
      'device.location.updated',
      point,
    );
  }

  emitPermissionChanged(
    ownerUserId: string,
    payload: {
      deviceId: string;
      foregroundPermissionGranted: boolean;
      backgroundPermissionGranted: boolean;
      gpsEnabled: boolean;
      recordedAt: Date;
    },
  ): void {
    this.emitToAuthorizedRooms(
      ownerUserId,
      payload.deviceId,
      'device.location.permission_changed',
      payload,
    );
  }

  emitRecoveryCaseEvent(
    event: 'recovery.case.created' | 'recovery.case.updated',
    ownerUserId: string,
    deviceId: string,
    payload: unknown,
  ): void {
    this.emitToAuthorizedRooms(ownerUserId, deviceId, event, payload);
  }

  emitSecurityEvent(
    ownerUserId: string,
    deviceId: string,
    event: string,
    payload: unknown,
  ): void {
    this.emitToAuthorizedRooms(ownerUserId, deviceId, event, payload);
  }

  emitSubscriptionUpdated(ownerUserId: string, payload: unknown): void {
    if (!this.server) {
      return;
    }
    this.server.to(`user:${ownerUserId}`).emit('subscription.updated', payload);
  }

  private emitToAuthorizedRooms(
    ownerUserId: string,
    deviceId: string,
    event: string,
    payload: unknown,
  ): void {
    if (!this.server) {
      return;
    }
    try {
      this.server
        .to([`user:${ownerUserId}`, `device:${deviceId}`])
        .emit(event, payload);
    } catch (err) {
      this.logger.warn('Failed to broadcast WebSocket event', 'LocationsGateway', {
        event,
        deviceId,
        error: err instanceof Error ? err.message : 'Unknown WebSocket error',
      });
    }
  }

  private extractToken(client: Socket): string | null {
    const authToken = client.handshake.auth?.token;
    if (typeof authToken === 'string' && authToken.trim().length > 0) {
      return authToken.replace(/^Bearer\s+/i, '').trim();
    }

    const authHeader = client.handshake.headers?.authorization;
    if (typeof authHeader === 'string' && authHeader.trim().length > 0) {
      return authHeader.replace(/^Bearer\s+/i, '').trim();
    }

    return null;
  }
}
