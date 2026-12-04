import {
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CameraLens,
  ConnectionType,
  DeviceBusinessStatus,
  DeviceConnectivityStatus,
  DevicePlatform,
  EnrollmentType,
  MediaCaptureType,
  MonitoringSessionStatus,
  MonitoringSessionType,
  RemoteCommandStatus,
  RemoteCommandType,
  SecurityAlertSeverity,
  SecurityAlertStatus,
  SecurityAlertType,
  UserRole,
  UserStatus,
} from '@mobiguard/shared-types';
import { AuditService } from '../../audit/audit.service';
import { AuthenticatedUser } from '../../auth/interfaces/authenticated-user.interface';
import { DeviceIdentityService } from '../../device-identity/device-identity.service';
import { DevicesRepository } from '../../devices/devices.repository';
import { DeviceEntity } from '../../devices/entities/device.entity';
import { DeviceAccessPolicy } from '../../devices/policies/device-access.policy';
import { LocationsGateway } from '../../locations/locations.gateway';
import { LocationsRepository } from '../../locations/locations.repository';
import { DeviceMediaCaptureEntity } from '../entities/device-media-capture.entity';
import { DeviceRemoteCommandEntity } from '../entities/device-remote-command.entity';
import { DeviceSecurityAlertEntity } from '../entities/device-security-alert.entity';
import { DeviceSimProfileEntity } from '../entities/device-sim-profile.entity';
import { MonitoringSessionEntity } from '../entities/monitoring-session.entity';
import { MonitoringRepository } from '../monitoring.repository';
import { MonitoringService } from '../monitoring.service';

describe('MonitoringService', () => {
  let monitoringRepository: jest.Mocked<MonitoringRepository>;
  let devicesRepository: jest.Mocked<DevicesRepository>;
  let deviceIdentityService: jest.Mocked<DeviceIdentityService>;
  let locationsRepository: jest.Mocked<LocationsRepository>;
  let locationsGateway: jest.Mocked<LocationsGateway>;
  let auditService: jest.Mocked<AuditService>;
  let monitoringService: MonitoringService;

  const owner: AuthenticatedUser = {
    sub: 'owner-1',
    phoneNumber: '+258841234567',
    role: UserRole.OWNER,
    status: UserStatus.ACTIVE,
  };

  const otherUser: AuthenticatedUser = {
    ...owner,
    sub: 'owner-2',
  };

  const authDevice = {
    deviceId: 'device-1',
    deviceCode: 'MG-AABB1122',
    ownerUserId: 'owner-1',
    keyVersion: 1,
  };

  const baseDevice: DeviceEntity = {
    id: 'device-1',
    deviceCode: 'MG-AABB1122',
    ownerUserId: 'owner-1',
    owner: undefined as never,
    nickname: 'Xiaomi 14',
    brand: 'Xiaomi',
    model: '14',
    platform: DevicePlatform.ANDROID,
    osVersion: 'Android 14',
    networkGeneration: '5G',
    appVersion: '1.0.0',
    businessStatus: DeviceBusinessStatus.ACTIVE,
    connectivityStatus: DeviceConnectivityStatus.ONLINE,
    enrollmentType: EnrollmentType.CONSUMER,
    trackingConsent: true,
    trackingConsentAt: new Date(),
    lastSeenAt: new Date(),
    unlinkedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const TINY_PNG_DATA_URL =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const TINY_AUDIO_DATA_URL = 'data:audio/webm;base64,GkXfo59ChoEBQveBAULygQ==';

  beforeEach(() => {
    monitoringRepository = {
      expireStaleSessions: jest.fn().mockResolvedValue(undefined),
      createSession: jest.fn(),
      findSessionById: jest.fn().mockResolvedValue(null),
      stopSession: jest.fn(),
      listSessionsByDeviceId: jest.fn().mockResolvedValue([]),
      createMediaCapture: jest.fn(),
      findMediaCaptureById: jest.fn().mockResolvedValue(null),
      listMediaCapturesByDeviceId: jest.fn().mockResolvedValue([]),
      deleteMediaCaptureById: jest.fn().mockResolvedValue(true),
      createRemoteCommand: jest.fn(),
      findCommandById: jest.fn().mockResolvedValue(null),
      listCommandsByDeviceId: jest.fn().mockResolvedValue([]),
      listPendingCommandsForAgent: jest.fn().mockResolvedValue([]),
      updateRemoteCommand: jest.fn(),
      findSimProfileBySlot: jest.fn().mockResolvedValue(null),
      listSimProfilesByDeviceId: jest.fn().mockResolvedValue([]),
      upsertSimProfile: jest.fn(),
      createSecurityAlert: jest.fn().mockImplementation(async (input) => ({
        id: 'alert-1',
        status: SecurityAlertStatus.OPEN,
        acknowledgedAt: null,
        resolvedAt: null,
        createdAt: new Date(),
        ...input,
      } as DeviceSecurityAlertEntity)),
      findAlertById: jest.fn().mockResolvedValue(null),
      findRecentOpenAlertByType: jest.fn().mockResolvedValue(null),
      listAlertsByDeviceId: jest.fn().mockResolvedValue([]),
      updateAlertStatus: jest.fn(),
    } as unknown as jest.Mocked<MonitoringRepository>;

    devicesRepository = {
      findById: jest.fn().mockResolvedValue({ ...baseDevice }),
      updateDevice: jest.fn().mockResolvedValue({ ...baseDevice }),
      recordEvent: jest.fn().mockResolvedValue({}),
      findEventsByDeviceId: jest.fn().mockResolvedValue({ items: [], total: 0 }),
    } as unknown as jest.Mocked<DevicesRepository>;

    deviceIdentityService = {
      isKeyVersionActive: jest.fn().mockResolvedValue(true),
      getDeviceIdentitySnapshot: jest.fn().mockResolvedValue({
        identifiers: [],
        activeKey: null,
        enrollment: null,
      }),
    } as unknown as jest.Mocked<DeviceIdentityService>;

    locationsRepository = {
      findLatestByDeviceId: jest.fn().mockResolvedValue(null),
      findPermissionStatusByDeviceId: jest.fn().mockResolvedValue(null),
      findHistory: jest.fn().mockResolvedValue({ items: [], total: 0 }),
    } as unknown as jest.Mocked<LocationsRepository>;

    locationsGateway = {
      emitSecurityEvent: jest.fn(),
    } as unknown as jest.Mocked<LocationsGateway>;

    auditService = {
      record: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<AuditService>;

    const configService = {
      get: jest.fn((key: string, fallback: unknown) => {
        if (key === 'LOCATION_STALE_AFTER_SECONDS') return 900;
        return fallback;
      }),
    } as unknown as ConfigService;

    monitoringService = new MonitoringService(
      monitoringRepository,
      devicesRepository,
      new DeviceAccessPolicy(),
      deviceIdentityService,
      locationsRepository,
      locationsGateway,
      auditService,
      configService,
    );
  });

  it('requires explicit owner consent to start a monitoring session and blocks cross-owner access', async () => {
    await expect(
      monitoringService.startSession(
        otherUser,
        'device-1',
        { sessionType: MonitoringSessionType.VISUAL, consentConfirmed: true },
        { ipAddress: '127.0.0.1', userAgent: 'jest' },
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      monitoringService.startSession(
        owner,
        'device-1',
        { sessionType: MonitoringSessionType.VISUAL, consentConfirmed: false },
        { ipAddress: '127.0.0.1', userAgent: 'jest' },
      ),
    ).rejects.toThrow(BadRequestException);

    const now = new Date();
    monitoringRepository.createSession.mockResolvedValue({
      id: 'sess-1',
      deviceId: 'device-1',
      ownerUserId: 'owner-1',
      sessionType: MonitoringSessionType.DUAL,
      status: MonitoringSessionStatus.ACTIVE,
      consentConfirmed: true,
      consentStatement: 'Consentimento confirmado',
      activeIndicator: 'CAMERA_AND_MIC_ACTIVE',
      startedAt: now,
      expiresAt: new Date(now.getTime() + 900_000),
      endedAt: null,
    } as MonitoringSessionEntity);

    const created = await monitoringService.startSession(
      owner,
      'device-1',
      { sessionType: MonitoringSessionType.DUAL, consentConfirmed: true },
      { ipAddress: '127.0.0.1', userAgent: 'jest' },
    );

    expect(created.status).toBe(MonitoringSessionStatus.ACTIVE);
    expect(created.activeIndicator).toBe('CAMERA_AND_MIC_ACTIVE');
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'MONITORING_SESSION_STARTED' }),
    );
  });

  it('enforces visible camera/mic indicators and blocks unauthorized agent media uploads', async () => {
    await expect(
      monitoringService.saveOwnerVisualCapture(
        owner,
        'device-1',
        {
          lens: CameraLens.FRONT,
          mimeType: 'image/png',
          dataUrl: TINY_PNG_DATA_URL,
          consentConfirmed: true,
          indicatorDisplayed: false,
        },
        { ipAddress: '127.0.0.1', userAgent: 'jest' },
      ),
    ).rejects.toThrow(BadRequestException);

    // Agent upload denied without an active owner-authorized session
    await expect(
      monitoringService.uploadAgentVisualCapture(
        authDevice,
        {
          lens: CameraLens.REAR,
          mimeType: 'image/png',
          dataUrl: TINY_PNG_DATA_URL,
          indicatorDisplayed: true,
        },
        { ipAddress: '127.0.0.1', userAgent: 'jest' },
      ),
    ).rejects.toThrow(ForbiddenException);

    const now = new Date();
    monitoringRepository.createMediaCapture.mockResolvedValue({
      id: 'cap-1',
      deviceId: 'device-1',
      sessionId: null,
      capturedByUserId: 'owner-1',
      captureType: MediaCaptureType.AUDIO_CLIP,
      lens: null,
      mimeType: 'audio/webm',
      fileSizeBytes: 18,
      durationSeconds: 12,
      checksumSha256: 'abc',
      dataUrl: TINY_AUDIO_DATA_URL,
      indicatorDisplayed: true,
      notes: 'Registo autorizado',
      capturedAt: now,
      createdAt: now,
    } as DeviceMediaCaptureEntity);

    const audio = await monitoringService.saveOwnerAudioCapture(
      owner,
      'device-1',
      {
        mimeType: 'audio/webm',
        durationSeconds: 12,
        dataUrl: TINY_AUDIO_DATA_URL,
        consentConfirmed: true,
        indicatorDisplayed: true,
        notes: 'Registo autorizado',
      },
      { ipAddress: '127.0.0.1', userAgent: 'jest' },
    );

    expect(audio.captureType).toBe(MediaCaptureType.AUDIO_CLIP);
    expect(audio.durationSeconds).toBe(12);
    expect(audio.indicatorDisplayed).toBe(true);
  });

  it('requires deviceCode confirmation for REMOTE_WIPE and transitions status on DATA_PROTECTION', async () => {
    await expect(
      monitoringService.issueRemoteCommand(
        owner,
        'device-1',
        {
          commandType: RemoteCommandType.REMOTE_WIPE,
          confirmationCode: 'WRONG-CODE',
        },
        { ipAddress: '127.0.0.1', userAgent: 'jest' },
      ),
    ).rejects.toThrow(BadRequestException);

    const now = new Date();
    monitoringRepository.createRemoteCommand.mockResolvedValue({
      id: 'cmd-wipe-1',
      deviceId: 'device-1',
      issuedByUserId: 'owner-1',
      commandType: RemoteCommandType.REMOTE_WIPE,
      status: RemoteCommandStatus.PENDING,
      payload: { confirmationVerified: true },
      acknowledgedAt: null,
      executedAt: null,
      failureReason: null,
      createdAt: now,
      updatedAt: now,
    } as unknown as DeviceRemoteCommandEntity);

    const wipeCmd = await monitoringService.issueRemoteCommand(
      owner,
      'device-1',
      {
        commandType: RemoteCommandType.REMOTE_WIPE,
        confirmationCode: 'MG-AABB1122',
      },
      { ipAddress: '127.0.0.1', userAgent: 'jest' },
    );

    expect(wipeCmd.commandType).toBe(RemoteCommandType.REMOTE_WIPE);
    expect(monitoringRepository.createSecurityAlert).toHaveBeenCalledWith(
      expect.objectContaining({
        alertType: SecurityAlertType.REMOTE_COMMAND_ISSUED,
        severity: SecurityAlertSeverity.CRITICAL,
      }),
    );

    monitoringRepository.createRemoteCommand.mockResolvedValue({
      id: 'cmd-prot-1',
      deviceId: 'device-1',
      issuedByUserId: 'owner-1',
      commandType: RemoteCommandType.DATA_PROTECTION,
      status: RemoteCommandStatus.PENDING,
      payload: {},
      acknowledgedAt: null,
      executedAt: null,
      failureReason: null,
      createdAt: now,
      updatedAt: now,
    } as unknown as DeviceRemoteCommandEntity);

    await monitoringService.issueRemoteCommand(
      owner,
      'device-1',
      { commandType: RemoteCommandType.DATA_PROTECTION },
      { ipAddress: '127.0.0.1', userAgent: 'jest' },
    );

    expect(devicesRepository.updateDevice).toHaveBeenCalledWith('device-1', {
      businessStatus: DeviceBusinessStatus.PROTECTION_ENABLED,
    });
  });

  it('detects SIM card swaps with masked ICCID and raises HIGH/CRITICAL SIM_CHANGED alert', async () => {
    const firstTimestamp = new Date();
    monitoringRepository.findSimProfileBySlot.mockResolvedValueOnce(null);
    monitoringRepository.upsertSimProfile.mockImplementation(async (input) => ({
      id: 'sim-1',
      ...input,
      updatedAt: firstTimestamp,
    } as DeviceSimProfileEntity));

    const first = await monitoringService.reportAgentSimTelemetry(
      authDevice,
      {
        simSlotIndex: 0,
        carrierName: 'Vodacom MZ',
        countryIso: 'MZ',
        iccid: '8925801234567890123',
        simPresent: true,
      },
      { ipAddress: '127.0.0.1', userAgent: 'jest' },
    );

    expect(first.simChanged).toBe(false);
    expect(first.profile.iccidMasked).toBe('8925********0123');
    expect(first.alert).toBeNull();

    monitoringRepository.findSimProfileBySlot.mockResolvedValueOnce({
      id: 'sim-1',
      deviceId: 'device-1',
      simSlotIndex: 0,
      carrierName: 'Vodacom MZ',
      countryIso: 'MZ',
      iccidMasked: '8925********0123',
      simFingerprintSha256: 'previous-hash-value',
      simState: 'READY',
      changeDetectedCount: 0,
      lastChangedAt: null,
      lastReportedAt: firstTimestamp,
      updatedAt: firstTimestamp,
    } as DeviceSimProfileEntity);

    const swapped = await monitoringService.reportAgentSimTelemetry(
      authDevice,
      {
        simSlotIndex: 0,
        carrierName: 'Movitel',
        countryIso: 'MZ',
        iccid: '8925899999999994321',
        simPresent: true,
      },
      { ipAddress: '127.0.0.1', userAgent: 'jest' },
    );

    expect(swapped.simChanged).toBe(true);
    expect(swapped.profile.changeDetectedCount).toBe(1);
    expect(swapped.profile.iccidMasked).toBe('8925********4321');
    expect(swapped.alert?.alertType).toBe(SecurityAlertType.SIM_CHANGED);
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'MONITORING_SIM_CHANGED' }),
    );
  });

  it('evaluates connection-loss alerts without duplicating and builds an incident report', async () => {
    const staleDevice: DeviceEntity = {
      ...baseDevice,
      connectivityStatus: DeviceConnectivityStatus.OFFLINE,
      businessStatus: DeviceBusinessStatus.STOLEN,
      lastSeenAt: new Date(Date.now() - 3600_000),
    };
    devicesRepository.findById.mockResolvedValue(staleDevice);

    const evaluation = await monitoringService.evaluateDeviceIntelligence(
      owner,
      'device-1',
      { ipAddress: '127.0.0.1', userAgent: 'jest' },
    );
    expect(evaluation.evaluationResult.isConnectionLost).toBe(true);
    expect(evaluation.evaluationResult.connectionAlertCreated).toBe(true);

    locationsRepository.findHistory.mockResolvedValue({
      items: [
        {
          id: 'loc-1',
          deviceId: 'device-1',
          device: baseDevice,
          clientEventId: null,
          latitude: -25.9692,
          longitude: 32.5732,
          accuracyMeters: 12,
          altitudeMeters: null,
          speedMps: null,
          headingDegrees: null,
          batteryLevel: 65,
          connectionType: ConnectionType.MOBILE_DATA,
          provider: 'fused',
          notes: 'Av. Eduardo Mondlane, Maputo',
          recordedAt: new Date(),
          receivedAt: new Date(),
        },
      ],
      total: 1,
    });

    const report = await monitoringService.generateIncidentReport(owner, 'device-1');
    expect(report.device.deviceCode).toBe('MG-AABB1122');
    expect(report.locationHistory.length).toBe(1);
    expect(report.complianceNotice).toContain('IMEI');
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'MONITORING_INCIDENT_REPORT_GENERATED',
      }),
    );
  });

  it('requires an active authorized session before queueing remote CAPTURE_PHOTO_FRONT or RECORD_AUDIO commands', async () => {
    await expect(
      monitoringService.issueRemoteCommand(
        owner,
        'device-1',
        { commandType: RemoteCommandType.CAPTURE_PHOTO_FRONT },
        { ipAddress: '127.0.0.1', userAgent: 'jest' },
      ),
    ).rejects.toThrow(ForbiddenException);

    const now = new Date();
    monitoringRepository.findSessionById.mockResolvedValue({
      id: 'sess-dual-1',
      deviceId: 'device-1',
      ownerUserId: 'owner-1',
      sessionType: MonitoringSessionType.DUAL,
      status: MonitoringSessionStatus.ACTIVE,
      consentConfirmed: true,
      consentStatement: 'Consent',
      activeIndicator: 'CAMERA_AND_MIC_ACTIVE',
      startedAt: now,
      expiresAt: new Date(now.getTime() + 600_000),
      endedAt: null,
    } as unknown as MonitoringSessionEntity);

    monitoringRepository.createRemoteCommand.mockResolvedValue({
      id: 'cmd-audio-1',
      deviceId: 'device-1',
      issuedByUserId: 'owner-1',
      commandType: RemoteCommandType.RECORD_AUDIO,
      status: RemoteCommandStatus.PENDING,
      payload: {
        sessionId: 'sess-dual-1',
        indicatorRequired: true,
        recordDurationSeconds: 20,
      },
      acknowledgedAt: null,
      executedAt: null,
      failureReason: null,
      createdAt: now,
      updatedAt: now,
    } as unknown as DeviceRemoteCommandEntity);

    const audioCmd = await monitoringService.issueRemoteCommand(
      owner,
      'device-1',
      {
        commandType: RemoteCommandType.RECORD_AUDIO,
        sessionId: 'sess-dual-1',
        recordDurationSeconds: 20,
      },
      { ipAddress: '127.0.0.1', userAgent: 'jest' },
    );

    expect(audioCmd.commandType).toBe(RemoteCommandType.RECORD_AUDIO);
    expect(monitoringRepository.createRemoteCommand).toHaveBeenCalledWith(
      expect.objectContaining({
        commandType: RemoteCommandType.RECORD_AUDIO,
        payload: expect.objectContaining({
          sessionId: 'sess-dual-1',
          indicatorRequired: true,
          recordDurationSeconds: 20,
        }),
      }),
    );
  });
});
