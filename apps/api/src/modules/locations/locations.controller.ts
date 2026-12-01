import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  LocationPointDto,
  LocationStatusResponseDto,
} from './dto/location-response.dto';
import {
  SubmitLocationDto,
  UpdateLocationStatusDto,
} from './dto/submit-location.dto';
import {
  type AuthenticatedDevice,
  CurrentDevice,
  DeviceAuthGuard,
} from './guards/device-auth.guard';
import { LocationsService } from './locations.service';

@ApiTags('Locations')
@ApiBearerAuth()
@UseGuards(ThrottlerGuard, DeviceAuthGuard)
@Controller('locations')
export class LocationsController {
  constructor(private readonly locationsService: LocationsService) {}

  @Post()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Submit authenticated GPS coordinates from a registered device',
  })
  @ApiCreatedResponse({ type: LocationPointDto })
  @ApiUnauthorizedResponse({ description: 'Missing, invalid, or revoked device token' })
  @ApiForbiddenResponse({ description: 'Tracking consent not granted or device ineligible' })
  @ApiTooManyRequestsResponse({ description: 'Location submission rate exceeded' })
  submitLocation(
    @CurrentDevice() device: AuthenticatedDevice,
    @Body() dto: SubmitLocationDto,
  ): Promise<LocationPointDto> {
    return this.locationsService.submitLocation(device, dto);
  }

  @Post('status')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Report device GPS availability, permission state, and connectivity without inventing coordinates',
  })
  @ApiOkResponse({ type: LocationStatusResponseDto })
  updateLocationStatus(
    @CurrentDevice() device: AuthenticatedDevice,
    @Body() dto: UpdateLocationStatusDto,
  ): Promise<LocationStatusResponseDto> {
    return this.locationsService.updateLocationStatus(device, dto);
  }
}
