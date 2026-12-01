import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { extractHttpClientMeta } from '../../common/http/request-meta.util';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { DeviceVerificationResponseDto } from '../device-identity/dto/device-identity-response.dto';
import { VerifyDeviceChallengeDto } from '../device-identity/dto/verify-device-challenge.dto';
import { DevicesService } from './devices.service';
import {
  DeviceResponseDto,
  PaginatedDeviceEventsResponseDto,
  PaginatedDevicesResponseDto,
} from './dto/device-response.dto';
import {
  ListDeviceEventsQueryDto,
  ListDevicesQueryDto,
} from './dto/list-devices-query.dto';
import { RegisterDeviceDto } from './dto/register-device.dto';
import { UpdateDeviceDto } from './dto/update-device.dto';

@ApiTags('Devices')
@Controller('devices')
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Register a mobile device under the authenticated owner' })
  @ApiCreatedResponse({ type: DeviceResponseDto })
  @ApiConflictResponse({ description: 'Hardware identifier already bound to another active device' })
  registerDevice(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: RegisterDeviceDto,
    @Req() req: Request,
  ): Promise<DeviceResponseDto> {
    return this.devicesService.registerDevice(
      actor,
      dto,
      extractHttpClientMeta(req),
    );
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List devices visible to the authenticated account' })
  @ApiOkResponse({ type: PaginatedDevicesResponseDto })
  listDevices(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: ListDevicesQueryDto,
  ): Promise<PaginatedDevicesResponseDto> {
    return this.devicesService.listDevices(actor, query);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get device details and identity summary' })
  @ApiOkResponse({ type: DeviceResponseDto })
  @ApiForbiddenResponse({ description: 'Insufficient permissions' })
  @ApiNotFoundResponse({ description: 'Device not found' })
  getDeviceById(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<DeviceResponseDto> {
    return this.devicesService.getDeviceById(actor, id);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update permitted device metadata, consent, or protection status' })
  @ApiOkResponse({ type: DeviceResponseDto })
  updateDevice(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDeviceDto,
    @Req() req: Request,
  ): Promise<DeviceResponseDto> {
    return this.devicesService.updateDevice(
      actor,
      id,
      dto,
      extractHttpClientMeta(req),
    );
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Unlink device and revoke active cryptographic keys' })
  @ApiOkResponse({ type: DeviceResponseDto })
  unlinkDevice(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<DeviceResponseDto> {
    return this.devicesService.unlinkDevice(
      actor,
      id,
      extractHttpClientMeta(req),
    );
  }

  @Post(':id/verify')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Verify cryptographic device identity using signed challenge and issue device token',
  })
  @ApiOkResponse({ type: DeviceVerificationResponseDto })
  @ApiUnauthorizedResponse({ description: 'Invalid, expired, or forged challenge signature' })
  @ApiTooManyRequestsResponse({ description: 'Too many verification attempts' })
  verifyDeviceIdentity(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VerifyDeviceChallengeDto,
    @Req() req: Request,
  ): Promise<DeviceVerificationResponseDto> {
    return this.devicesService.verifyDeviceIdentity(
      id,
      dto,
      extractHttpClientMeta(req),
    );
  }

  @Get(':id/events')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List device security and registration events' })
  @ApiOkResponse({ type: PaginatedDeviceEventsResponseDto })
  listDeviceEvents(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ListDeviceEventsQueryDto,
  ): Promise<PaginatedDeviceEventsResponseDto> {
    return this.devicesService.listDeviceEvents(actor, id, query);
  }
}
