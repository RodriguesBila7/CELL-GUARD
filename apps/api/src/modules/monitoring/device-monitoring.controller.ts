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
} from '@nestjs/swagger';
import type { Request } from 'express';
import { extractHttpClientMeta } from '../../common/http/request-meta.util';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import {
  CreateAudioCaptureDto,
  CreateVisualCaptureDto,
  IssueRemoteCommandDto,
  MediaCaptureDto,
  MonitoringSessionDto,
  RemoteCommandDto,
  ReportSimTelemetryDto,
  SecurityAlertDto,
  StartMonitoringSessionDto,
  UpdateSecurityAlertDto,
} from './dto/monitoring.dto';
import { MonitoringService } from './monitoring.service';

@ApiTags('Monitoring')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('devices')
export class DeviceMonitoringController {
  constructor(private readonly monitoringService: MonitoringService) {}

  @Get(':id/monitoring/intelligence')
  @ApiOperation({
    summary:
      'Get authorized device security intelligence, visual/audio sessions, remote commands, SIM baseline, and alerts',
  })
  @ApiOkResponse({ description: 'Device intelligence overview' })
  @ApiForbiddenResponse({ description: 'Ownership or RBAC policy denied access' })
  @ApiNotFoundResponse({ description: 'Device not found' })
  getDeviceIntelligence(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) deviceId: string,
  ) {
    return this.monitoringService.getDeviceIntelligence(actor, deviceId);
  }

  @Post(':id/monitoring/intelligence/evaluate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Evaluate device connection-loss and telemetry health alerts on demand',
  })
  evaluateDeviceIntelligence(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) deviceId: string,
    @Req() req: Request,
  ) {
    return this.monitoringService.evaluateDeviceIntelligence(
      actor,
      deviceId,
      extractHttpClientMeta(req),
    );
  }

  @Post(':id/monitoring/sessions')
  @ApiOperation({
    summary:
      'Start an explicit owner-authorized visual or audio monitoring session with mandatory visible indicator',
  })
  @ApiCreatedResponse({ type: MonitoringSessionDto })
  startSession(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) deviceId: string,
    @Body() dto: StartMonitoringSessionDto,
    @Req() req: Request,
  ): Promise<MonitoringSessionDto> {
    return this.monitoringService.startSession(
      actor,
      deviceId,
      dto,
      extractHttpClientMeta(req),
    );
  }

  @Post(':id/monitoring/sessions/:sessionId/stop')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Stop an active authorized monitoring session' })
  @ApiOkResponse({ type: MonitoringSessionDto })
  stopSession(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) deviceId: string,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Req() req: Request,
  ): Promise<MonitoringSessionDto> {
    return this.monitoringService.stopSession(
      actor,
      deviceId,
      sessionId,
      extractHttpClientMeta(req),
    );
  }

  @Post(':id/monitoring/captures')
  @ApiOperation({
    summary:
      'Record an authorized front or rear visual capture with visible camera indicator',
  })
  @ApiCreatedResponse({ type: MediaCaptureDto })
  createVisualCapture(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) deviceId: string,
    @Body() dto: CreateVisualCaptureDto,
    @Req() req: Request,
  ): Promise<MediaCaptureDto> {
    return this.monitoringService.saveOwnerVisualCapture(
      actor,
      deviceId,
      dto,
      extractHttpClientMeta(req),
    );
  }

  @Post(':id/monitoring/audio')
  @ApiOperation({
    summary:
      'Record an authorized audio clip with active microphone indicator',
  })
  @ApiCreatedResponse({ type: MediaCaptureDto })
  createAudioCapture(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) deviceId: string,
    @Body() dto: CreateAudioCaptureDto,
    @Req() req: Request,
  ): Promise<MediaCaptureDto> {
    return this.monitoringService.saveOwnerAudioCapture(
      actor,
      deviceId,
      dto,
      extractHttpClientMeta(req),
    );
  }

  @Delete(':id/monitoring/captures/:captureId')
  @ApiOperation({
    summary: 'Delete an authorized visual or audio capture with audit log',
  })
  deleteMediaCapture(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) deviceId: string,
    @Param('captureId', ParseUUIDPipe) captureId: string,
    @Req() req: Request,
  ) {
    return this.monitoringService.deleteMediaCapture(
      actor,
      deviceId,
      captureId,
      extractHttpClientMeta(req),
    );
  }

  @Post(':id/monitoring/commands')
  @ApiOperation({
    summary:
      'Issue an audited remote security command (lock, alarm, screen message, data protection, or confirmed wipe)',
  })
  @ApiCreatedResponse({ type: RemoteCommandDto })
  issueRemoteCommand(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) deviceId: string,
    @Body() dto: IssueRemoteCommandDto,
    @Req() req: Request,
  ): Promise<RemoteCommandDto> {
    return this.monitoringService.issueRemoteCommand(
      actor,
      deviceId,
      dto,
      extractHttpClientMeta(req),
    );
  }

  @Post(':id/monitoring/commands/:commandId/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel a pending remote security command' })
  @ApiOkResponse({ type: RemoteCommandDto })
  cancelRemoteCommand(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) deviceId: string,
    @Param('commandId', ParseUUIDPipe) commandId: string,
    @Req() req: Request,
  ): Promise<RemoteCommandDto> {
    return this.monitoringService.cancelRemoteCommand(
      actor,
      deviceId,
      commandId,
      extractHttpClientMeta(req),
    );
  }

  @Post(':id/monitoring/sim-telemetry')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Register or verify hashed SIM baseline and automatically detect SIM card changes',
  })
  reportSimTelemetry(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) deviceId: string,
    @Body() dto: ReportSimTelemetryDto,
    @Req() req: Request,
  ) {
    return this.monitoringService.reportOwnerSimTelemetry(
      actor,
      deviceId,
      dto,
      extractHttpClientMeta(req),
    );
  }

  @Patch(':id/monitoring/alerts/:alertId')
  @ApiOperation({ summary: 'Acknowledge or resolve a device security alert' })
  @ApiOkResponse({ type: SecurityAlertDto })
  updateAlertStatus(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) deviceId: string,
    @Param('alertId', ParseUUIDPipe) alertId: string,
    @Body() dto: UpdateSecurityAlertDto,
    @Req() req: Request,
  ): Promise<SecurityAlertDto> {
    return this.monitoringService.updateAlertStatus(
      actor,
      deviceId,
      alertId,
      dto,
      extractHttpClientMeta(req),
    );
  }

  @Get(':id/monitoring/incident-report')
  @ApiOperation({
    summary:
      'Generate structured security and recovery incident dossier including SIM, connection, media, commands, and timeline',
  })
  generateIncidentReport(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) deviceId: string,
  ) {
    return this.monitoringService.generateIncidentReport(actor, deviceId);
  }
}
