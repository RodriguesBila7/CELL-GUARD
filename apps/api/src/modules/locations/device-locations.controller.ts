import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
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
import type { Request, Response } from 'express';
import { extractHttpClientMeta } from '../../common/http/request-meta.util';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { LocationHistoryQueryDto } from './dto/location-query.dto';
import {
  ClearLocationsResponseDto,
  DeleteLocationResponseDto,
  LatestLocationResponseDto,
  LocationPointDto,
  LocationStatusResponseDto,
  PaginatedLocationHistoryDto,
} from './dto/location-response.dto';
import { SubmitLocationDto } from './dto/submit-location.dto';
import { UpdateLocationDto } from './dto/update-location.dto';
import { LocationsService } from './locations.service';

@ApiTags('Locations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('devices')
export class DeviceLocationsController {
  constructor(private readonly locationsService: LocationsService) {}

  @Post(':id/locations/check-in')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Submit authorized GPS coordinates from an authenticated owner session (Android/iOS Web GPS check-in)',
  })
  @ApiCreatedResponse({ type: LocationPointDto })
  @ApiForbiddenResponse({ description: 'Insufficient ownership or missing tracking consent' })
  @ApiNotFoundResponse({ description: 'Device not found' })
  @ApiTooManyRequestsResponse({ description: 'Check-in rate limit exceeded' })
  checkInLocation(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitLocationDto,
    @Req() req: Request,
  ): Promise<LocationPointDto> {
    return this.locationsService.checkInLocation(
      actor,
      id,
      dto,
      extractHttpClientMeta(req),
    );
  }

  @Post(':id/locations')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Create a new authorized location point or calibrated checkpoint',
  })
  @ApiCreatedResponse({ type: LocationPointDto })
  @ApiForbiddenResponse({ description: 'Insufficient ownership or missing tracking consent' })
  @ApiNotFoundResponse({ description: 'Device not found' })
  createLocationPoint(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitLocationDto,
    @Req() req: Request,
  ): Promise<LocationPointDto> {
    return this.locationsService.checkInLocation(
      actor,
      id,
      dto,
      extractHttpClientMeta(req),
    );
  }

  @Get(':id/locations/latest')
  @ApiOperation({ summary: 'Get the latest authorized location for a device' })
  @ApiOkResponse({ type: LatestLocationResponseDto })
  @ApiForbiddenResponse({ description: 'Insufficient ownership or role permissions' })
  @ApiNotFoundResponse({ description: 'Device not found' })
  getLatestLocation(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<LatestLocationResponseDto> {
    return this.locationsService.getLatestLocation(actor, id);
  }

  @Get(':id/locations/history')
  @ApiOperation({ summary: 'Get paginated location history for a device' })
  @ApiOkResponse({ type: PaginatedLocationHistoryDto })
  getLocationHistory(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: LocationHistoryQueryDto,
  ): Promise<PaginatedLocationHistoryDto> {
    return this.locationsService.getLocationHistory(actor, id, query);
  }

  @Get(':id/locations/stream')
  @ApiOperation({
    summary:
      'Stream real-time Server-Sent Events (SSE) location updates for an authorized device',
  })
  streamDeviceLocations(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    return this.locationsService.streamDeviceLocations(actor, id, req, res);
  }

  @Get(':id/locations/:locationId')
  @ApiOperation({ summary: 'Get a single location point by ID for a device' })
  @ApiOkResponse({ type: LocationPointDto })
  @ApiForbiddenResponse({ description: 'Insufficient ownership or role permissions' })
  @ApiNotFoundResponse({ description: 'Device or location record not found' })
  getLocationById(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('locationId', ParseUUIDPipe) locationId: string,
  ): Promise<LocationPointDto> {
    return this.locationsService.getLocationById(actor, id, locationId);
  }

  @Patch(':id/locations/:locationId')
  @ApiOperation({
    summary: 'Update or calibrate coordinates, accuracy, or operator notes of a location point',
  })
  @ApiOkResponse({ type: LocationPointDto })
  @ApiForbiddenResponse({ description: 'Insufficient ownership or role permissions' })
  @ApiNotFoundResponse({ description: 'Device or location record not found' })
  updateLocationPoint(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('locationId', ParseUUIDPipe) locationId: string,
    @Body() dto: UpdateLocationDto,
    @Req() req: Request,
  ): Promise<LocationPointDto> {
    return this.locationsService.updateLocation(
      actor,
      id,
      locationId,
      dto,
      extractHttpClientMeta(req),
    );
  }

  @Delete(':id/locations/:locationId')
  @ApiOperation({ summary: 'Delete a specific location record from device history' })
  @ApiOkResponse({ type: DeleteLocationResponseDto })
  @ApiForbiddenResponse({ description: 'Insufficient ownership or role permissions' })
  @ApiNotFoundResponse({ description: 'Device or location record not found' })
  deleteLocationPoint(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('locationId', ParseUUIDPipe) locationId: string,
    @Req() req: Request,
  ): Promise<DeleteLocationResponseDto> {
    return this.locationsService.deleteLocation(
      actor,
      id,
      locationId,
      extractHttpClientMeta(req),
    );
  }

  @Delete(':id/locations')
  @ApiOperation({ summary: 'Clear all recorded location history for a device' })
  @ApiOkResponse({ type: ClearLocationsResponseDto })
  @ApiForbiddenResponse({ description: 'Insufficient ownership or role permissions' })
  @ApiNotFoundResponse({ description: 'Device not found' })
  clearLocationHistory(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<ClearLocationsResponseDto> {
    return this.locationsService.clearLocationHistory(
      actor,
      id,
      extractHttpClientMeta(req),
    );
  }

  @Get(':id/location-status')
  @ApiOperation({
    summary: 'Get real-time connectivity, GPS availability, and permission status for a device',
  })
  @ApiOkResponse({ type: LocationStatusResponseDto })
  getLocationStatus(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<LocationStatusResponseDto> {
    return this.locationsService.getLocationStatus(actor, id);
  }
}
