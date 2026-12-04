import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CameraLens,
  DeviceBusinessStatus,
  DeviceConnectivityStatus,
  MediaCaptureType,
  MonitoringSessionStatus,
  MonitoringSessionType,
  RemoteCommandStatus,
  RemoteCommandType,
  SecurityAlertSeverity,
  SecurityAlertStatus,
  SecurityAlertType,
} from '@mobiguard/shared-types';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import {
  DeviceClientMeta,
  DeviceIdentityService,
} from '../device-identity/device-identity.service';
import { DeviceResponseDto } from '../devices/dto/device-response.dto';
import { DevicesRepository } from '../devices/devices.repository';
import { DeviceEntity } from '../devices/entities/device.entity';
import { DeviceAccessPolicy } from '../devices/policies/device-access.policy';
import { LocationPointDto } from '../locations/dto/location-response.dto';
import { AuthenticatedDevice } from '../locations/guards/device-auth.guard';
import { LocationsGateway } from '../locations/locations.gateway';
import { LocationsRepository } from '../locations/locations.repository';
import {
  AcknowledgeRemoteCommandDto,
  CreateAudioCaptureDto,
  CreateVisualCaptureDto,
  IssueRemoteCommandDto,
  MediaCaptureDto,
  MonitoringSessionDto,
  RemoteCommandDto,
  ReportSimTelemetryDto,
  SecurityAlertDto,
  SimProfileDto,
  StartMonitoringSessionDto,
  UpdateSecurityAlertDto,
} from './dto/monitoring.dto';
import { MonitoringRepository } from './monitoring.repository';

const MAX_VISUAL_BYTES = 750_000;
const MAX_AUDIO_BYTES = 1_250_000;
const CONNECTION_ALERT_DEDUPE_MS = 30 * 60 * 1000;

@Injectable()
export class MonitoringService {
  private readonly staleAfterSeconds: number;

  constructor(
    private readonly monitoringRepository: MonitoringRepository,
    private readonly devicesRepository: DevicesRepository,
    private readonly deviceAccessPolicy: DeviceAccessPolicy,
    private readonly deviceIdentityService: DeviceIdentityService,
    private readonly locationsRepository: LocationsRepository,
    private readonly locationsGateway: LocationsGateway,
    private readonly auditService: AuditService,
    configService: ConfigService,
  ) {
    this.staleAfterSeconds = Number(
      configService.get<number>('LOCATION_STALE_AFTER_SECONDS', 900),
    );
  }

  async getDeviceIntelligence(actor: AuthenticatedUser, deviceId: string) {
    const device = await this.requireReadableDevice(actor, deviceId);
    await this.monitoringRepository.expireStaleSessions(device.id, new Date());

    const [
      identitySnapshot,
      latestLoc,
      locStatus,
      sessions,
      captures,
      commands,
      simProfiles,
      alerts,
      events,
    ] = await Promise.all([
      this.deviceIdentityService.getDeviceIdentitySnapshot(device.id),
      this.locationsRepository.findLatestByDeviceId(device.id),
      this.locationsRepository.findPermissionStatusByDeviceId(device.id),
      this.monitoringRepository.listSessionsByDeviceId(device.id, 15),
      this.monitoringRepository.listMediaCapturesByDeviceId(device.id, 30),
      this.monitoringRepository.listCommandsByDeviceId(device.id, 30),
      this.monitoringRepository.listSimProfilesByDeviceId(device.id),
      this.monitoringRepository.listAlertsByDeviceId(device.id, 40),
      this.devicesRepository.findEventsByDeviceId(device.id, 1, 30),
    ]);

    const latestPointDto = latestLoc
      ? LocationPointDto.fromEntity(latestLoc, this.staleAfterSeconds)
      : null;

    const visualCaptures = captures
      .filter((c) => c.captureType !== MediaCaptureType.AUDIO_CLIP)
      .map(MediaCaptureDto.fromEntity);
    const audioCaptures = captures
      .filter((c) => c.captureType === MediaCaptureType.AUDIO_CLIP)
      .map(MediaCaptureDto.fromEntity);

    const lastSeenAgeSeconds = device.lastSeenAt
      ? Math.max(0, Math.floor((Date.now() - device.lastSeenAt.getTime()) / 1000))
      : null;

    return {
      device: DeviceResponseDto.fromEntity(device, identitySnapshot),
      connectionHealth: {
        connectivityStatus: device.connectivityStatus,
        lastSeenAt: device.lastSeenAt,
        lastSeenAgeSeconds,
        isConnectionLost:
          device.connectivityStatus === DeviceConnectivityStatus.OFFLINE ||
          (lastSeenAgeSeconds !== null &&
            lastSeenAgeSeconds > this.staleAfterSeconds),
        staleThresholdSeconds: this.staleAfterSeconds,
      },
      locationIntelligence: {
        latestLocation: latestPointDto,
        permissionStatus: locStatus
          ? {
              consentGranted: locStatus.consentGranted,
              foregroundPermissionGranted: locStatus.foregroundPermissionGranted,
              backgroundPermissionGranted: locStatus.backgroundPermissionGranted,
              gpsEnabled: locStatus.gpsEnabled,
              trackingProfile: locStatus.trackingProfile,
              lastStatusAt: locStatus.lastStatusAt,
            }
          : null,
      },
      sessions: sessions.map(MonitoringSessionDto.fromEntity),
      visualCaptures,
      audioCaptures,
      remoteCommands: commands.map(RemoteCommandDto.fromEntity),
      simProfiles: simProfiles.map(SimProfileDto.fromEntity),
      alerts: alerts.map(SecurityAlertDto.fromEntity),
      activityTimeline: events.items.map((evt) => ({
        id: evt.id,
        eventType: evt.eventType,
        payload: evt.payload,
        createdAt: evt.createdAt,
      })),
      technicalNotice: {
        imeiLimitation:
          'O IMEI por si só não ativa câmara, microfone, bloqueio nem apagamento. Todas as funções exigem app MobiGuard pré-instalada, permissões do sistema concedidas e autorização explícita do proprietário.',
        requiresExplicitConsent: true,
        requiresVisibleIndicators: true,
      },
    };
  }

  async evaluateDeviceIntelligence(
    actor: AuthenticatedUser,
    deviceId: string,
    meta: DeviceClientMeta,
  ) {
    const device = await this.requireManageableDevice(actor, deviceId);
    const now = new Date();
    await this.monitoringRepository.expireStaleSessions(device.id, now);

    const latestLoc = await this.locationsRepository.findLatestByDeviceId(
      device.id,
    );
    const referenceDate = latestLoc?.recordedAt ?? device.lastSeenAt ?? null;
    const staleSeconds = referenceDate
      ? Math.max(0, Math.floor((now.getTime() - referenceDate.getTime()) / 1000))
      : null;

    let connectionAlertCreated = false;
    const isConnectionLost =
      device.connectivityStatus === DeviceConnectivityStatus.OFFLINE ||
      (staleSeconds !== null && staleSeconds > this.staleAfterSeconds);

    if (isConnectionLost && device.trackingConsent) {
      const recentOpen = await this.monitoringRepository.findRecentOpenAlertByType(
        device.id,
        SecurityAlertType.CONNECTION_LOST,
        new Date(now.getTime() - CONNECTION_ALERT_DEDUPE_MS),
      );

      if (!recentOpen) {
        const highPriority =
          device.businessStatus === DeviceBusinessStatus.STOLEN ||
          device.businessStatus === DeviceBusinessStatus.RECOVERY_IN_PROGRESS ||
          device.businessStatus === DeviceBusinessStatus.PROTECTION_ENABLED;

        await this.monitoringRepository.createSecurityAlert({
          deviceId: device.id,
          ownerUserId: device.ownerUserId,
          alertType: SecurityAlertType.CONNECTION_LOST,
          severity: highPriority
            ? SecurityAlertSeverity.HIGH
            : SecurityAlertSeverity.MEDIUM,
          title: 'Perda de conexão / telemetria em atraso',
          description: staleSeconds
            ? `Equipamento ${device.deviceCode} sem telemetria recente há ${staleSeconds}s (estado: ${device.connectivityStatus}).`
            : `Equipamento ${device.deviceCode} encontra-se offline sem comunicações recentes.`,
          metadata: {
            connectivityStatus: device.connectivityStatus,
            staleSeconds,
            thresholdSeconds: this.staleAfterSeconds,
          },
        });
        connectionAlertCreated = true;

        await this.devicesRepository.recordEvent({
          deviceId: device.id,
          eventType: 'MONITORING_CONNECTION_LOST_ALERT',
          actorUserId: actor.sub,
          payload: { staleSeconds, connectivityStatus: device.connectivityStatus },
        });
      }
    }

    await this.auditService.record({
      actorUserId: actor.sub,
      action: 'MONITORING_INTELLIGENCE_EVALUATED',
      resourceType: 'device',
      resourceId: device.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { isConnectionLost, connectionAlertCreated },
    });

    const summary = await this.getDeviceIntelligence(actor, device.id);
    return {
      ...summary,
      evaluationResult: {
        isConnectionLost,
        connectionAlertCreated,
        evaluatedAt: now.toISOString(),
      },
    };
  }

  async startSession(
    actor: AuthenticatedUser,
    deviceId: string,
    dto: StartMonitoringSessionDto,
    meta: DeviceClientMeta,
  ): Promise<MonitoringSessionDto> {
    const device = await this.requireManageableDevice(actor, deviceId);
    this.assertOwnerConsentAndEligible(device);

    if (!dto.consentConfirmed) {
      throw new BadRequestException(
        'Explicit owner authorization is required to start visual or audio monitoring',
      );
    }

    const now = new Date();
    await this.monitoringRepository.expireStaleSessions(device.id, now);

    const durationMinutes = dto.durationMinutes ?? 15;
    const expiresAt = new Date(now.getTime() + durationMinutes * 60_000);
    const activeIndicator =
      dto.sessionType === MonitoringSessionType.VISUAL
        ? 'CAMERA_ACTIVE'
        : dto.sessionType === MonitoringSessionType.AUDIO
          ? 'MICROPHONE_ACTIVE'
          : 'CAMERA_AND_MIC_ACTIVE';

    const statement =
      dto.consentStatement?.trim() ||
      `Autorização explícita do proprietário para sessão ${dto.sessionType} transparente por ${durationMinutes} minutos com indicador visível (${activeIndicator}).`;

    const session = await this.monitoringRepository.createSession({
      deviceId: device.id,
      ownerUserId: device.ownerUserId,
      sessionType: dto.sessionType,
      consentConfirmed: true,
      consentStatement: statement,
      activeIndicator,
      expiresAt,
    });

    await this.monitoringRepository.createSecurityAlert({
      deviceId: device.id,
      ownerUserId: device.ownerUserId,
      alertType: SecurityAlertType.MEDIA_SESSION_AUTHORIZED,
      severity: SecurityAlertSeverity.LOW,
      title: `Sessão ${dto.sessionType} autorizada`,
      description: `Sessão iniciada pelo proprietário com indicador visível ativo (${activeIndicator}) até ${expiresAt.toISOString()}.`,
      metadata: {
        sessionId: session.id,
        sessionType: dto.sessionType,
        activeIndicator,
      },
    });

    await Promise.all([
      this.devicesRepository.recordEvent({
        deviceId: device.id,
        eventType: 'MONITORING_SESSION_STARTED',
        actorUserId: actor.sub,
        payload: {
          sessionId: session.id,
          sessionType: session.sessionType,
          activeIndicator,
          expiresAt: expiresAt.toISOString(),
        },
      }),
      this.auditService.record({
        actorUserId: actor.sub,
        action: 'MONITORING_SESSION_STARTED',
        resourceType: 'device',
        resourceId: device.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          sessionId: session.id,
          sessionType: session.sessionType,
        },
      }),
    ]);

    const result = MonitoringSessionDto.fromEntity(session);
    this.locationsGateway.emitSecurityEvent(
      device.ownerUserId,
      device.id,
      'monitoring.session.started',
      result,
    );
    return result;
  }

  async stopSession(
    actor: AuthenticatedUser,
    deviceId: string,
    sessionId: string,
    meta: DeviceClientMeta,
  ): Promise<MonitoringSessionDto> {
    const device = await this.requireManageableDevice(actor, deviceId);
    const existing = await this.monitoringRepository.findSessionById(
      device.id,
      sessionId,
    );
    if (!existing) {
      throw new NotFoundException('Monitoring session not found');
    }
    if (existing.status !== MonitoringSessionStatus.ACTIVE) {
      return MonitoringSessionDto.fromEntity(existing);
    }

    const now = new Date();
    const stopped = await this.monitoringRepository.stopSession(
      device.id,
      sessionId,
      now,
    );

    await Promise.all([
      this.devicesRepository.recordEvent({
        deviceId: device.id,
        eventType: 'MONITORING_SESSION_STOPPED',
        actorUserId: actor.sub,
        payload: { sessionId, sessionType: existing.sessionType },
      }),
      this.auditService.record({
        actorUserId: actor.sub,
        action: 'MONITORING_SESSION_STOPPED',
        resourceType: 'device',
        resourceId: device.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { sessionId },
      }),
    ]);

    return MonitoringSessionDto.fromEntity(stopped ?? existing);
  }

  async saveOwnerVisualCapture(
    actor: AuthenticatedUser,
    deviceId: string,
    dto: CreateVisualCaptureDto,
    meta: DeviceClientMeta,
  ): Promise<MediaCaptureDto> {
    const device = await this.requireManageableDevice(actor, deviceId);
    this.assertOwnerConsentAndEligible(device);

    const session = await this.verifyAuthorizedCaptureSession(
      device.id,
      dto.sessionId,
      [MonitoringSessionType.VISUAL, MonitoringSessionType.DUAL],
      Boolean(dto.consentConfirmed),
    );

    return this.persistVisualCapture({
      device,
      sessionId: session?.id ?? null,
      capturedByUserId: actor.sub,
      dto,
      meta,
    });
  }

  async saveOwnerAudioCapture(
    actor: AuthenticatedUser,
    deviceId: string,
    dto: CreateAudioCaptureDto,
    meta: DeviceClientMeta,
  ): Promise<MediaCaptureDto> {
    const device = await this.requireManageableDevice(actor, deviceId);
    this.assertOwnerConsentAndEligible(device);

    const session = await this.verifyAuthorizedCaptureSession(
      device.id,
      dto.sessionId,
      [MonitoringSessionType.AUDIO, MonitoringSessionType.DUAL],
      Boolean(dto.consentConfirmed),
    );

    return this.persistAudioCapture({
      device,
      sessionId: session?.id ?? null,
      capturedByUserId: actor.sub,
      dto,
      meta,
    });
  }

  async deleteMediaCapture(
    actor: AuthenticatedUser,
    deviceId: string,
    captureId: string,
    meta: DeviceClientMeta,
  ): Promise<{ deleted: true; captureId: string }> {
    const device = await this.requireManageableDevice(actor, deviceId);
    const existing = await this.monitoringRepository.findMediaCaptureById(
      device.id,
      captureId,
    );
    if (!existing) {
      throw new NotFoundException('Media capture record not found');
    }

    await this.monitoringRepository.deleteMediaCaptureById(device.id, captureId);

    await Promise.all([
      this.devicesRepository.recordEvent({
        deviceId: device.id,
        eventType: 'MONITORING_MEDIA_DELETED',
        actorUserId: actor.sub,
        payload: { captureId, captureType: existing.captureType },
      }),
      this.auditService.record({
        actorUserId: actor.sub,
        action: 'MONITORING_MEDIA_DELETED',
        resourceType: 'device',
        resourceId: device.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { captureId, captureType: existing.captureType },
      }),
    ]);

    return { deleted: true, captureId };
  }

  async issueRemoteCommand(
    actor: AuthenticatedUser,
    deviceId: string,
    dto: IssueRemoteCommandDto,
    meta: DeviceClientMeta,
  ): Promise<RemoteCommandDto> {
    const device = await this.requireManageableDevice(actor, deviceId);

    if (device.businessStatus === DeviceBusinessStatus.UNLINKED) {
      throw new ConflictException(
        'Cannot issue remote commands for an unlinked device',
      );
    }

    if (
      dto.commandType === RemoteCommandType.LOCK_SCREEN_MESSAGE &&
      !dto.lockMessage?.trim()
    ) {
      throw new BadRequestException(
        'lockMessage is required when issuing LOCK_SCREEN_MESSAGE',
      );
    }

    if (
      dto.commandType === RemoteCommandType.REMOTE_WIPE
    ) {
      const provided = dto.confirmationCode?.trim().toUpperCase();
      if (!provided || provided !== device.deviceCode.toUpperCase()) {
        throw new BadRequestException(
          `Explicit confirmation code (${device.deviceCode}) is required to authorize REMOTE_WIPE`,
        );
      }
    }

    let authorizedMediaSessionId: string | undefined;
    if (
      dto.commandType === RemoteCommandType.CAPTURE_PHOTO_FRONT ||
      dto.commandType === RemoteCommandType.CAPTURE_PHOTO_REAR ||
      dto.commandType === RemoteCommandType.RECORD_AUDIO
    ) {
      this.assertOwnerConsentAndEligible(device);
      const allowedSessionTypes =
        dto.commandType === RemoteCommandType.RECORD_AUDIO
          ? [MonitoringSessionType.AUDIO, MonitoringSessionType.DUAL]
          : [MonitoringSessionType.VISUAL, MonitoringSessionType.DUAL];
      const activeSession = await this.verifyAuthorizedCaptureSession(
        device.id,
        dto.sessionId,
        allowedSessionTypes,
        false,
      );
      if (!activeSession) {
        throw new ForbiddenException(
          'An active owner-authorized visual or audio monitoring session is required before triggering remote device capture',
        );
      }
      authorizedMediaSessionId = activeSession.id;
    }

    const commandPayload: Record<string, unknown> = {
      ...(dto.lockMessage?.trim() ? { lockMessage: dto.lockMessage.trim() } : {}),
      ...(dto.contactPhone?.trim()
        ? { contactPhone: dto.contactPhone.trim() }
        : {}),
      ...(dto.commandType === RemoteCommandType.AUDIBLE_ALARM
        ? { alarmDurationSeconds: dto.alarmDurationSeconds ?? 30 }
        : {}),
      ...(authorizedMediaSessionId
        ? {
            sessionId: authorizedMediaSessionId,
            indicatorRequired: true,
            ...(dto.commandType === RemoteCommandType.RECORD_AUDIO
              ? { recordDurationSeconds: dto.recordDurationSeconds ?? 15 }
              : {
                  lens:
                    dto.commandType === RemoteCommandType.CAPTURE_PHOTO_FRONT
                      ? CameraLens.FRONT
                      : CameraLens.REAR,
                }),
          }
        : {}),
      ...(dto.commandType === RemoteCommandType.REMOTE_WIPE
        ? {
            confirmationVerified: true,
            requiresInstalledAgentAndDeviceAdmin: true,
            enrollmentType: device.enrollmentType,
          }
        : {}),
      issuedAt: new Date().toISOString(),
    };

    const command = await this.monitoringRepository.createRemoteCommand({
      deviceId: device.id,
      issuedByUserId: actor.sub,
      commandType: dto.commandType,
      payload: commandPayload,
    });

    if (
      dto.commandType === RemoteCommandType.DATA_PROTECTION &&
      (device.businessStatus === DeviceBusinessStatus.ACTIVE ||
        device.businessStatus === DeviceBusinessStatus.PENDING)
    ) {
      await this.devicesRepository.updateDevice(device.id, {
        businessStatus: DeviceBusinessStatus.PROTECTION_ENABLED,
      });
      await this.monitoringRepository.createSecurityAlert({
        deviceId: device.id,
        ownerUserId: device.ownerUserId,
        alertType: SecurityAlertType.STATUS_CHANGE,
        severity: SecurityAlertSeverity.MEDIUM,
        title: 'Proteção de dados ativada',
        description: `O estado de negócio do equipamento ${device.deviceCode} transitou para PROTECTION_ENABLED.`,
        metadata: { commandId: command.id },
      });
    }

    if (
      dto.commandType === RemoteCommandType.REMOTE_WIPE ||
      dto.commandType === RemoteCommandType.REMOTE_LOCK
    ) {
      await this.monitoringRepository.createSecurityAlert({
        deviceId: device.id,
        ownerUserId: device.ownerUserId,
        alertType: SecurityAlertType.REMOTE_COMMAND_ISSUED,
        severity:
          dto.commandType === RemoteCommandType.REMOTE_WIPE
            ? SecurityAlertSeverity.CRITICAL
            : SecurityAlertSeverity.HIGH,
        title:
          dto.commandType === RemoteCommandType.REMOTE_WIPE
            ? 'Pedido de apagamento remoto confirmado'
            : 'Pedido de bloqueio remoto emitido',
        description:
          dto.commandType === RemoteCommandType.REMOTE_WIPE
            ? `Apagamento remoto autorizado para ${device.deviceCode}. A execução exige app MobiGuard instalada com política de Administrador de Dispositivo ou Android Enterprise.`
            : `Comando REMOTE_LOCK colocado na fila segura para ${device.deviceCode}.`,
        metadata: {
          commandId: command.id,
          commandType: dto.commandType,
        },
      });
    }

    await Promise.all([
      this.devicesRepository.recordEvent({
        deviceId: device.id,
        eventType: 'MONITORING_REMOTE_COMMAND_ISSUED',
        actorUserId: actor.sub,
        payload: {
          commandId: command.id,
          commandType: command.commandType,
        },
      }),
      this.auditService.record({
        actorUserId: actor.sub,
        action: `MONITORING_COMMAND_${dto.commandType}`,
        resourceType: 'device',
        resourceId: device.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          commandId: command.id,
          commandType: dto.commandType,
        },
      }),
    ]);

    const result = RemoteCommandDto.fromEntity(command);
    this.locationsGateway.emitSecurityEvent(
      device.ownerUserId,
      device.id,
      'monitoring.command.issued',
      result,
    );
    return result;
  }

  async cancelRemoteCommand(
    actor: AuthenticatedUser,
    deviceId: string,
    commandId: string,
    meta: DeviceClientMeta,
  ): Promise<RemoteCommandDto> {
    const device = await this.requireManageableDevice(actor, deviceId);
    const existing = await this.monitoringRepository.findCommandById(
      device.id,
      commandId,
    );
    if (!existing) {
      throw new NotFoundException('Remote command not found');
    }
    if (
      existing.status === RemoteCommandStatus.EXECUTED ||
      existing.status === RemoteCommandStatus.CANCELLED
    ) {
      throw new ConflictException(
        `Cannot cancel command in status ${existing.status}`,
      );
    }

    const updated = await this.monitoringRepository.updateRemoteCommand(
      device.id,
      commandId,
      { status: RemoteCommandStatus.CANCELLED },
    );

    await this.auditService.record({
      actorUserId: actor.sub,
      action: 'MONITORING_COMMAND_CANCELLED',
      resourceType: 'device',
      resourceId: device.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { commandId, commandType: existing.commandType },
    });

    return RemoteCommandDto.fromEntity(updated ?? existing);
  }

  async reportOwnerSimTelemetry(
    actor: AuthenticatedUser,
    deviceId: string,
    dto: ReportSimTelemetryDto,
    meta: DeviceClientMeta,
  ) {
    const device = await this.requireManageableDevice(actor, deviceId);
    return this.processSimTelemetry(device, actor.sub, dto, meta);
  }

  async updateAlertStatus(
    actor: AuthenticatedUser,
    deviceId: string,
    alertId: string,
    dto: UpdateSecurityAlertDto,
    meta: DeviceClientMeta,
  ): Promise<SecurityAlertDto> {
    const device = await this.requireManageableDevice(actor, deviceId);
    const alert = await this.monitoringRepository.findAlertById(
      device.id,
      alertId,
    );
    if (!alert) {
      throw new NotFoundException('Security alert not found');
    }

    const now = new Date();
    const updated = await this.monitoringRepository.updateAlertStatus(
      device.id,
      alertId,
      {
        status: dto.status,
        ...(dto.status === SecurityAlertStatus.ACKNOWLEDGED && !alert.acknowledgedAt
          ? { acknowledgedAt: now }
          : {}),
        ...(dto.status === SecurityAlertStatus.RESOLVED
          ? {
              acknowledgedAt: alert.acknowledgedAt ?? now,
              resolvedAt: now,
            }
          : {}),
      },
    );

    await this.auditService.record({
      actorUserId: actor.sub,
      action: 'MONITORING_ALERT_UPDATED',
      resourceType: 'device',
      resourceId: device.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { alertId, status: dto.status },
    });

    return SecurityAlertDto.fromEntity(updated ?? alert);
  }

  async generateIncidentReport(actor: AuthenticatedUser, deviceId: string) {
    const intelligence = await this.getDeviceIntelligence(actor, deviceId);
    const locations = await this.locationsRepository.findHistory({
      deviceId,
      page: 1,
      limit: 30,
    });

    await this.auditService.record({
      actorUserId: actor.sub,
      action: 'MONITORING_INCIDENT_REPORT_GENERATED',
      resourceType: 'device',
      resourceId: deviceId,
    });

    return {
      generatedAt: new Date().toISOString(),
      device: intelligence.device,
      connectionHealth: intelligence.connectionHealth,
      simProfiles: intelligence.simProfiles,
      latestLocation: intelligence.locationIntelligence.latestLocation,
      locationHistory: locations.items.map((loc) =>
        LocationPointDto.fromEntity(loc, this.staleAfterSeconds),
      ),
      alerts: intelligence.alerts,
      remoteCommands: intelligence.remoteCommands,
      authorizedMediaSummary: [
        ...intelligence.visualCaptures,
        ...intelligence.audioCaptures,
      ].map((m) => ({
        id: m.id,
        captureType: m.captureType,
        lens: m.lens,
        mimeType: m.mimeType,
        fileSizeBytes: m.fileSizeBytes,
        durationSeconds: m.durationSeconds,
        checksumSha256: m.checksumSha256,
        indicatorDisplayed: m.indicatorDisplayed,
        capturedAt: m.capturedAt,
        notes: m.notes,
      })),
      activityTimeline: intelligence.activityTimeline,
      complianceNotice: intelligence.technicalNotice.imeiLimitation,
    };
  }

  // --- Authenticated Enrolled Device Agent Endpoints ---

  async pollAgentWork(authDevice: AuthenticatedDevice) {
    const device = await this.requireEligibleAuthenticatedDevice(authDevice);
    const now = new Date();
    await Promise.all([
      this.monitoringRepository.expireStaleSessions(device.id, now),
      this.markDeviceSeen(device),
    ]);

    const [commands, sessions] = await Promise.all([
      this.monitoringRepository.listPendingCommandsForAgent(device.id),
      this.monitoringRepository.listSessionsByDeviceId(device.id, 10),
    ]);

    const activeSessions = sessions.filter(
      (s) =>
        s.status === MonitoringSessionStatus.ACTIVE &&
        s.expiresAt.getTime() > now.getTime(),
    );

    return {
      deviceId: device.id,
      serverTime: now.toISOString(),
      pendingCommands: commands.map(RemoteCommandDto.fromEntity),
      authorizedSessions: activeSessions.map(MonitoringSessionDto.fromEntity),
    };
  }

  async acknowledgeAgentCommand(
    authDevice: AuthenticatedDevice,
    commandId: string,
    dto: AcknowledgeRemoteCommandDto,
  ): Promise<RemoteCommandDto> {
    const device = await this.requireEligibleAuthenticatedDevice(authDevice);
    const existing = await this.monitoringRepository.findCommandById(
      device.id,
      commandId,
    );
    if (!existing) {
      throw new NotFoundException('Remote command not found');
    }

    const now = new Date();
    const updated = await this.monitoringRepository.updateRemoteCommand(
      device.id,
      commandId,
      {
        status: dto.status,
        acknowledgedAt: existing.acknowledgedAt ?? now,
        ...(dto.status === RemoteCommandStatus.EXECUTED
          ? { executedAt: now }
          : {}),
        ...(dto.failureReason !== undefined
          ? { failureReason: dto.failureReason.trim() || null }
          : {}),
      },
    );

    await Promise.all([
      this.markDeviceSeen(device),
      this.devicesRepository.recordEvent({
        deviceId: device.id,
        eventType: 'MONITORING_COMMAND_ACK',
        payload: {
          commandId,
          commandType: existing.commandType,
          status: dto.status,
        },
      }),
    ]);

    const result = RemoteCommandDto.fromEntity(updated ?? existing);
    this.locationsGateway.emitSecurityEvent(
      device.ownerUserId,
      device.id,
      'monitoring.command.updated',
      result,
    );
    return result;
  }

  async uploadAgentVisualCapture(
    authDevice: AuthenticatedDevice,
    dto: CreateVisualCaptureDto,
    meta: DeviceClientMeta,
  ): Promise<MediaCaptureDto> {
    const device = await this.requireEligibleAuthenticatedDevice(authDevice);
    const session = await this.verifyAuthorizedCaptureSession(
      device.id,
      dto.sessionId,
      [MonitoringSessionType.VISUAL, MonitoringSessionType.DUAL],
      false,
    );
    if (!session) {
      throw new ForbiddenException(
        'Enrolled device requires an active owner-authorized visual monitoring session',
      );
    }

    await this.markDeviceSeen(device);
    return this.persistVisualCapture({
      device,
      sessionId: session.id,
      capturedByUserId: null,
      dto,
      meta,
    });
  }

  async uploadAgentAudioCapture(
    authDevice: AuthenticatedDevice,
    dto: CreateAudioCaptureDto,
    meta: DeviceClientMeta,
  ): Promise<MediaCaptureDto> {
    const device = await this.requireEligibleAuthenticatedDevice(authDevice);
    const session = await this.verifyAuthorizedCaptureSession(
      device.id,
      dto.sessionId,
      [MonitoringSessionType.AUDIO, MonitoringSessionType.DUAL],
      false,
    );
    if (!session) {
      throw new ForbiddenException(
        'Enrolled device requires an active owner-authorized audio monitoring session',
      );
    }

    await this.markDeviceSeen(device);
    return this.persistAudioCapture({
      device,
      sessionId: session.id,
      capturedByUserId: null,
      dto,
      meta,
    });
  }

  async reportAgentSimTelemetry(
    authDevice: AuthenticatedDevice,
    dto: ReportSimTelemetryDto,
    meta: DeviceClientMeta,
  ) {
    const device = await this.requireEligibleAuthenticatedDevice(authDevice);
    await this.markDeviceSeen(device);
    return this.processSimTelemetry(device, null, dto, meta);
  }

  // --- Internal Domain Helpers ---

  private async persistVisualCapture(params: {
    device: DeviceEntity;
    sessionId: string | null;
    capturedByUserId: string | null;
    dto: CreateVisualCaptureDto;
    meta: DeviceClientMeta;
  }): Promise<MediaCaptureDto> {
    const { device, sessionId, capturedByUserId, dto, meta } = params;
    if (dto.indicatorDisplayed === false) {
      throw new BadRequestException(
        'Visible active camera indicator is mandatory during authorized capture',
      );
    }

    const { byteLength, sha256 } = this.inspectBase64DataUrl(
      dto.dataUrl,
      MAX_VISUAL_BYTES,
    );
    const capturedAt = this.parseTimestamp(dto.capturedAt);
    const captureType =
      dto.lens === CameraLens.FRONT
        ? MediaCaptureType.PHOTO_FRONT
        : MediaCaptureType.PHOTO_REAR;

    const entity = await this.monitoringRepository.createMediaCapture({
      deviceId: device.id,
      sessionId,
      capturedByUserId,
      captureType,
      lens: dto.lens,
      mimeType: dto.mimeType.toLowerCase(),
      fileSizeBytes: byteLength,
      durationSeconds: null,
      checksumSha256: sha256,
      dataUrl: dto.dataUrl,
      indicatorDisplayed: true,
      notes: dto.notes?.trim() || null,
      capturedAt,
    });

    await Promise.all([
      this.devicesRepository.recordEvent({
        deviceId: device.id,
        eventType: 'MONITORING_VISUAL_CAPTURED',
        actorUserId: capturedByUserId,
        payload: {
          captureId: entity.id,
          captureType,
          lens: dto.lens,
          fileSizeBytes: byteLength,
          indicatorDisplayed: true,
        },
      }),
      this.auditService.record({
        actorUserId: capturedByUserId ?? device.ownerUserId,
        action: 'MONITORING_VISUAL_CAPTURED',
        resourceType: 'device',
        resourceId: device.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { captureId: entity.id, lens: dto.lens },
      }),
    ]);

    const result = MediaCaptureDto.fromEntity(entity);
    this.locationsGateway.emitSecurityEvent(
      device.ownerUserId,
      device.id,
      'monitoring.capture.created',
      result,
    );
    return result;
  }

  private async persistAudioCapture(params: {
    device: DeviceEntity;
    sessionId: string | null;
    capturedByUserId: string | null;
    dto: CreateAudioCaptureDto;
    meta: DeviceClientMeta;
  }): Promise<MediaCaptureDto> {
    const { device, sessionId, capturedByUserId, dto, meta } = params;
    if (dto.indicatorDisplayed === false) {
      throw new BadRequestException(
        'Visible active microphone indicator is mandatory during audio capture',
      );
    }

    const { byteLength, sha256 } = this.inspectBase64DataUrl(
      dto.dataUrl,
      MAX_AUDIO_BYTES,
    );
    const capturedAt = this.parseTimestamp(dto.capturedAt);

    const entity = await this.monitoringRepository.createMediaCapture({
      deviceId: device.id,
      sessionId,
      capturedByUserId,
      captureType: MediaCaptureType.AUDIO_CLIP,
      lens: null,
      mimeType: dto.mimeType.toLowerCase(),
      fileSizeBytes: byteLength,
      durationSeconds: dto.durationSeconds,
      checksumSha256: sha256,
      dataUrl: dto.dataUrl,
      indicatorDisplayed: true,
      notes: dto.notes?.trim() || null,
      capturedAt,
    });

    await Promise.all([
      this.devicesRepository.recordEvent({
        deviceId: device.id,
        eventType: 'MONITORING_AUDIO_CAPTURED',
        actorUserId: capturedByUserId,
        payload: {
          captureId: entity.id,
          durationSeconds: dto.durationSeconds,
          fileSizeBytes: byteLength,
          indicatorDisplayed: true,
        },
      }),
      this.auditService.record({
        actorUserId: capturedByUserId ?? device.ownerUserId,
        action: 'MONITORING_AUDIO_CAPTURED',
        resourceType: 'device',
        resourceId: device.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          captureId: entity.id,
          durationSeconds: dto.durationSeconds,
        },
      }),
    ]);

    const result = MediaCaptureDto.fromEntity(entity);
    this.locationsGateway.emitSecurityEvent(
      device.ownerUserId,
      device.id,
      'monitoring.capture.created',
      result,
    );
    return result;
  }

  private async processSimTelemetry(
    device: DeviceEntity,
    actorUserId: string | null,
    dto: ReportSimTelemetryDto,
    meta: DeviceClientMeta,
  ) {
    const slot = dto.simSlotIndex ?? 0;
    const now = new Date();
    const carrierName = dto.carrierName.trim() || 'Desconhecida';
    const countryIso = dto.countryIso?.trim().toUpperCase() || null;
    const normalizedIccid = dto.simPresent
      ? (dto.iccid ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase()
      : '';

    if (dto.simPresent && normalizedIccid.length < 8) {
      throw new BadRequestException(
        'SIM identifier (ICCID) must contain at least 8 alphanumeric characters when SIM is present',
      );
    }

    const fingerprintInput = dto.simPresent
      ? `PRESENT:${normalizedIccid}`
      : 'ABSENT:NO_SIM';
    const simFingerprintSha256 = createHash('sha256')
      .update(fingerprintInput)
      .digest('hex');
    const iccidMasked = dto.simPresent
      ? this.maskIccid(normalizedIccid)
      : 'SEM CARTÃO SIM';

    const existing = await this.monitoringRepository.findSimProfileBySlot(
      device.id,
      slot,
    );

    const simChanged =
      existing !== null && existing.simFingerprintSha256 !== simFingerprintSha256;
    const changeDetectedCount = simChanged
      ? existing.changeDetectedCount + 1
      : (existing?.changeDetectedCount ?? 0);
    const simState = !dto.simPresent
      ? 'ABSENT'
      : simChanged
        ? 'CHANGED'
        : 'READY';

    const savedProfile = await this.monitoringRepository.upsertSimProfile({
      deviceId: device.id,
      simSlotIndex: slot,
      carrierName,
      countryIso,
      iccidMasked,
      simFingerprintSha256,
      simState,
      changeDetectedCount,
      lastChangedAt: simChanged ? now : (existing?.lastChangedAt ?? null),
      lastReportedAt: now,
    });

    let alertCreated: SecurityAlertDto | null = null;
    if (simChanged) {
      const alertEntity = await this.monitoringRepository.createSecurityAlert({
        deviceId: device.id,
        ownerUserId: device.ownerUserId,
        alertType: SecurityAlertType.SIM_CHANGED,
        severity:
          !dto.simPresent ||
          device.businessStatus === DeviceBusinessStatus.STOLEN ||
          device.businessStatus === DeviceBusinessStatus.PROTECTION_ENABLED ||
          device.businessStatus === DeviceBusinessStatus.RECOVERY_IN_PROGRESS
            ? SecurityAlertSeverity.CRITICAL
            : SecurityAlertSeverity.HIGH,
        title: !dto.simPresent
          ? `Cartão SIM removido (Slot ${slot + 1})`
          : `Alteração de cartão SIM detetada (Slot ${slot + 1})`,
        description: !dto.simPresent
          ? `O cartão SIM anterior (${existing.carrierName} ${existing.iccidMasked}) foi removido do equipamento ${device.deviceCode}.`
          : `Substituição de SIM detetada em ${device.deviceCode}: anterior ${existing.carrierName} (${existing.iccidMasked}) → novo ${carrierName} (${iccidMasked}).`,
        metadata: {
          simSlotIndex: slot,
          previousCarrier: existing.carrierName,
          previousIccidMasked: existing.iccidMasked,
          newCarrier: carrierName,
          newIccidMasked: iccidMasked,
          changeCount: changeDetectedCount,
        },
      });
      alertCreated = SecurityAlertDto.fromEntity(alertEntity);

      await Promise.all([
        this.devicesRepository.recordEvent({
          deviceId: device.id,
          eventType: 'DEVICE_SIM_CHANGED',
          actorUserId,
          payload: {
            simSlotIndex: slot,
            previousCarrier: existing.carrierName,
            newCarrier: carrierName,
            newIccidMasked: iccidMasked,
            changeDetectedCount,
          },
        }),
        this.auditService.record({
          actorUserId: actorUserId ?? device.ownerUserId,
          action: 'MONITORING_SIM_CHANGED',
          resourceType: 'device',
          resourceId: device.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: {
            simSlotIndex: slot,
            newCarrier: carrierName,
            newIccidMasked: iccidMasked,
          },
        }),
      ]);

      this.locationsGateway.emitSecurityEvent(
        device.ownerUserId,
        device.id,
        'monitoring.sim.changed',
        alertCreated,
      );
    }

    return {
      profile: SimProfileDto.fromEntity(savedProfile),
      simChanged,
      alert: alertCreated,
    };
  }

  private async verifyAuthorizedCaptureSession(
    deviceId: string,
    sessionId: string | undefined,
    allowedTypes: MonitoringSessionType[],
    allowInlineConsent: boolean,
  ) {
    const now = new Date();
    await this.monitoringRepository.expireStaleSessions(deviceId, now);

    if (sessionId) {
      const session = await this.monitoringRepository.findSessionById(
        deviceId,
        sessionId,
      );
      if (!session) {
        throw new NotFoundException('Monitoring session not found');
      }
      if (session.status !== MonitoringSessionStatus.ACTIVE) {
        throw new ForbiddenException(
          `Monitoring session is ${session.status} and cannot accept new captures`,
        );
      }
      if (!allowedTypes.includes(session.sessionType)) {
        throw new BadRequestException(
          `Monitoring session type ${session.sessionType} does not permit this capture type`,
        );
      }
      return session;
    }

    const sessions = await this.monitoringRepository.listSessionsByDeviceId(
      deviceId,
      10,
    );
    const activeMatch =
      sessions.find(
        (s) =>
          s.status === MonitoringSessionStatus.ACTIVE &&
          allowedTypes.includes(s.sessionType),
      ) ?? null;

    if (!activeMatch && !allowInlineConsent) {
      throw new ForbiddenException(
        'An active owner-authorized monitoring session or explicit consent confirmation is required',
      );
    }
    return activeMatch;
  }

  private inspectBase64DataUrl(
    dataUrl: string,
    maxBytes: number,
  ): { byteLength: number; sha256: string } {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) {
      throw new BadRequestException('Invalid base64 data URL');
    }
    const base64Body = dataUrl.slice(commaIdx + 1);
    const buffer = Buffer.from(base64Body, 'base64');
    if (buffer.byteLength === 0) {
      throw new BadRequestException('Media payload is empty');
    }
    if (buffer.byteLength > maxBytes) {
      throw new BadRequestException(
        `Media payload exceeds maximum permitted size (${maxBytes} bytes)`,
      );
    }
    const sha256 = createHash('sha256').update(buffer).digest('hex');
    return { byteLength: buffer.byteLength, sha256 };
  }

  private maskIccid(iccid: string): string {
    if (iccid.length <= 8) {
      return `${iccid.slice(0, 2)}****${iccid.slice(-2)}`;
    }
    return `${iccid.slice(0, 4)}********${iccid.slice(-4)}`;
  }

  private parseTimestamp(value?: string): Date {
    const parsed = value ? new Date(value) : new Date();
    if (Number.isNaN(parsed.getTime())) {
      throw new BadRequestException('Invalid capturedAt timestamp');
    }
    return parsed;
  }

  private async markDeviceSeen(device: DeviceEntity): Promise<void> {
    await this.devicesRepository.updateDevice(device.id, {
      connectivityStatus: DeviceConnectivityStatus.ONLINE,
      lastSeenAt: new Date(),
    });
  }

  private assertOwnerConsentAndEligible(device: DeviceEntity): void {
    if (
      device.businessStatus === DeviceBusinessStatus.UNLINKED ||
      device.businessStatus === DeviceBusinessStatus.SUSPENDED
    ) {
      throw new ForbiddenException(
        `Device in status ${device.businessStatus} cannot run monitoring sessions`,
      );
    }
    if (!device.trackingConsent) {
      throw new ForbiddenException(
        'Explicit owner consent must be active on this device before monitoring',
      );
    }
  }

  private async requireReadableDevice(
    actor: AuthenticatedUser,
    deviceId: string,
  ): Promise<DeviceEntity> {
    const device = await this.devicesRepository.findById(deviceId);
    if (!device) {
      throw new NotFoundException('Device not found');
    }
    this.deviceAccessPolicy.assertCanRead(actor, device);
    return device;
  }

  private async requireManageableDevice(
    actor: AuthenticatedUser,
    deviceId: string,
  ): Promise<DeviceEntity> {
    const device = await this.devicesRepository.findById(deviceId);
    if (!device) {
      throw new NotFoundException('Device not found');
    }
    this.deviceAccessPolicy.assertCanManage(actor, device);
    return device;
  }

  private async requireEligibleAuthenticatedDevice(
    authDevice: AuthenticatedDevice,
  ): Promise<DeviceEntity> {
    const device = await this.devicesRepository.findById(authDevice.deviceId);
    if (!device) {
      throw new UnauthorizedException('Device not found');
    }
    if (
      device.businessStatus === DeviceBusinessStatus.UNLINKED ||
      device.businessStatus === DeviceBusinessStatus.SUSPENDED
    ) {
      throw new ForbiddenException(
        `Device status ${device.businessStatus} is not permitted`,
      );
    }
    if (!device.trackingConsent) {
      throw new ForbiddenException(
        'Owner consent is required before device telemetry or capture submission',
      );
    }
    const keyActive = await this.deviceIdentityService.isKeyVersionActive(
      device.id,
      authDevice.keyVersion,
    );
    if (!keyActive) {
      throw new UnauthorizedException('Device key is revoked or rotated');
    }
    return device;
  }
}
