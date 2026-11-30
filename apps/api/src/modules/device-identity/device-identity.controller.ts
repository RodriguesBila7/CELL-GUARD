import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { DeviceIdentityService } from './device-identity.service';
import {
  DeviceChallengeResponseDto,
  DeviceKeyResponseDto,
} from './dto/device-identity-response.dto';
import { ProvisionDeviceKeyDto } from './dto/provision-device-key.dto';

@ApiTags('Device Identity')
@Controller('device-identity')
export class DeviceIdentityController {
  constructor(private readonly deviceIdentityService: DeviceIdentityService) {}

  @Post(':deviceId/keys')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Provision or rotate a cryptographic public key for a device' })
  @ApiCreatedResponse({ type: DeviceKeyResponseDto })
  @ApiForbiddenResponse({ description: 'Insufficient ownership or role permissions' })
  @ApiNotFoundResponse({ description: 'Device not found' })
  provisionKey(
    @Param('deviceId', ParseUUIDPipe) deviceId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: ProvisionDeviceKeyDto,
  ): Promise<DeviceKeyResponseDto> {
    return this.deviceIdentityService.provisionDeviceKey(deviceId, actor, dto);
  }

  @Get(':deviceId/keys')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List cryptographic key versions registered for a device' })
  @ApiOkResponse({ type: [DeviceKeyResponseDto] })
  @ApiForbiddenResponse({ description: 'Insufficient ownership or role permissions' })
  listKeys(
    @Param('deviceId', ParseUUIDPipe) deviceId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<DeviceKeyResponseDto[]> {
    return this.deviceIdentityService.listDeviceKeys(deviceId, actor);
  }

  @Post(':deviceId/keys/:keyId/revoke')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke a device cryptographic key' })
  @ApiOkResponse({ type: DeviceKeyResponseDto })
  revokeKey(
    @Param('deviceId', ParseUUIDPipe) deviceId: string,
    @Param('keyId', ParseUUIDPipe) keyId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<DeviceKeyResponseDto> {
    return this.deviceIdentityService.revokeDeviceKey(deviceId, keyId, actor);
  }

  @Post(':deviceId/challenges')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Issue a single-use cryptographic challenge nonce for device authentication',
  })
  @ApiCreatedResponse({ type: DeviceChallengeResponseDto })
  @ApiTooManyRequestsResponse({ description: 'Too many challenge requests' })
  createChallenge(
    @Param('deviceId', ParseUUIDPipe) deviceId: string,
  ): Promise<DeviceChallengeResponseDto> {
    return this.deviceIdentityService.createChallenge(deviceId);
  }
}
