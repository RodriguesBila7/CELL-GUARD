import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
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
import type { Request } from 'express';
import { extractHttpClientMeta } from '../../common/http/request-meta.util';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { LocationHistoryQueryDto } from './dto/location-query.dto';
import {
  LatestLocationResponseDto,
  LocationPointDto,
  LocationStatusResponseDto,
  PaginatedLocationHistoryDto,
} from './dto/location-response.dto';
import { SubmitLocationDto } from './dto/submit-location.dto';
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
