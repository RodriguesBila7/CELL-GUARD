import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { LocationHistoryQueryDto } from './dto/location-query.dto';
import {
  LatestLocationResponseDto,
  LocationStatusResponseDto,
  PaginatedLocationHistoryDto,
} from './dto/location-response.dto';
import { LocationsService } from './locations.service';

@ApiTags('Locations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('devices')
export class DeviceLocationsController {
  constructor(private readonly locationsService: LocationsService) {}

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
