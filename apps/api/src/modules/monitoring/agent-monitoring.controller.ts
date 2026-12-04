import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { extractHttpClientMeta } from '../../common/http/request-meta.util';
import {
  type AuthenticatedDevice,
  CurrentDevice,
  DeviceAuthGuard,
} from '../locations/guards/device-auth.guard';
import {
  AcknowledgeRemoteCommandDto,
  CreateAudioCaptureDto,
  CreateVisualCaptureDto,
  MediaCaptureDto,
  RemoteCommandDto,
  ReportSimTelemetryDto,
} from './dto/monitoring.dto';
import { MonitoringService } from './monitoring.service';

@ApiTags('Monitoring Agent')
@ApiBearerAuth()
@UseGuards(ThrottlerGuard, DeviceAuthGuard)
@Controller('monitoring/agent')
export class AgentMonitoringController {
  constructor(private readonly monitoringService: MonitoringService) {}

  @Get('commands')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Poll pending remote security commands and active authorized monitoring sessions from an enrolled device',
  })
  @ApiOkResponse({ description: 'Pending commands and active authorized sessions' })
  @ApiUnauthorizedResponse({ description: 'Invalid or revoked device token' })
  pollWork(@CurrentDevice() device: AuthenticatedDevice) {
    return this.monitoringService.pollAgentWork(device);
  }

  @Post('commands/:commandId/ack')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Acknowledge delivery or execution of a remote command' })
  @ApiOkResponse({ type: RemoteCommandDto })
  ackCommand(
    @CurrentDevice() device: AuthenticatedDevice,
    @Param('commandId', ParseUUIDPipe) commandId: string,
    @Body() dto: AcknowledgeRemoteCommandDto,
  ): Promise<RemoteCommandDto> {
    return this.monitoringService.acknowledgeAgentCommand(
      device,
      commandId,
      dto,
    );
  }

  @Post('captures')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Upload authorized front or rear camera capture during an active owner-approved session',
  })
  @ApiCreatedResponse({ type: MediaCaptureDto })
  @ApiForbiddenResponse({
    description: 'Active authorized visual monitoring session is required',
  })
  uploadCapture(
    @CurrentDevice() device: AuthenticatedDevice,
    @Body() dto: CreateVisualCaptureDto,
    @Req() req: Request,
  ): Promise<MediaCaptureDto> {
    return this.monitoringService.uploadAgentVisualCapture(
      device,
      dto,
      extractHttpClientMeta(req),
    );
  }

  @Post('audio')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Upload authorized audio clip during an active owner-approved session with active microphone indicator',
  })
  @ApiCreatedResponse({ type: MediaCaptureDto })
  @ApiForbiddenResponse({
    description: 'Active authorized audio monitoring session is required',
  })
  uploadAudio(
    @CurrentDevice() device: AuthenticatedDevice,
    @Body() dto: CreateAudioCaptureDto,
    @Req() req: Request,
  ): Promise<MediaCaptureDto> {
    return this.monitoringService.uploadAgentAudioCapture(
      device,
      dto,
      extractHttpClientMeta(req),
    );
  }

  @Post('sim-telemetry')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Report hashed SIM card state and carrier telemetry for SIM-swap detection',
  })
  reportSimTelemetry(
    @CurrentDevice() device: AuthenticatedDevice,
    @Body() dto: ReportSimTelemetryDto,
    @Req() req: Request,
  ) {
    return this.monitoringService.reportAgentSimTelemetry(
      device,
      dto,
      extractHttpClientMeta(req),
    );
  }
}
