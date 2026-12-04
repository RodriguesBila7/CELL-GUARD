import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThan, Repository } from 'typeorm';
import {
  CameraLens,
  MediaCaptureType,
  MonitoringSessionStatus,
  MonitoringSessionType,
  RemoteCommandStatus,
  RemoteCommandType,
  SecurityAlertSeverity,
  SecurityAlertStatus,
  SecurityAlertType,
} from '@mobiguard/shared-types';
import { DeviceMediaCaptureEntity } from './entities/device-media-capture.entity';
import { DeviceRemoteCommandEntity } from './entities/device-remote-command.entity';
import { DeviceSecurityAlertEntity } from './entities/device-security-alert.entity';
import { DeviceSimProfileEntity } from './entities/device-sim-profile.entity';
import { MonitoringSessionEntity } from './entities/monitoring-session.entity';

export interface CreateMonitoringSessionInput {
  deviceId: string;
  ownerUserId: string;
  sessionType: MonitoringSessionType;
  consentConfirmed: boolean;
  consentStatement: string;
  activeIndicator: string;
  expiresAt: Date;
}

export interface CreateMediaCaptureInput {
  deviceId: string;
  sessionId: string | null;
  capturedByUserId: string | null;
  captureType: MediaCaptureType;
  lens: CameraLens | null;
  mimeType: string;
  fileSizeBytes: number;
  durationSeconds: number | null;
  checksumSha256: string;
  dataUrl: string;
  indicatorDisplayed: boolean;
  notes: string | null;
  capturedAt: Date;
}

export interface CreateRemoteCommandInput {
  deviceId: string;
  issuedByUserId: string;
  commandType: RemoteCommandType;
  payload: Record<string, unknown> | null;
}

export interface UpsertSimProfileInput {
  deviceId: string;
  simSlotIndex: number;
  carrierName: string;
  countryIso: string | null;
  iccidMasked: string;
  simFingerprintSha256: string;
  simState: string;
  changeDetectedCount: number;
  lastChangedAt: Date | null;
  lastReportedAt: Date;
}

export interface CreateSecurityAlertInput {
  deviceId: string;
  ownerUserId: string;
  alertType: SecurityAlertType;
  severity: SecurityAlertSeverity;
  title: string;
  description: string;
  metadata: Record<string, unknown> | null;
}

@Injectable()
export class MonitoringRepository {
  constructor(
    @InjectRepository(MonitoringSessionEntity)
    private readonly sessionRepo: Repository<MonitoringSessionEntity>,
    @InjectRepository(DeviceMediaCaptureEntity)
    private readonly mediaRepo: Repository<DeviceMediaCaptureEntity>,
    @InjectRepository(DeviceRemoteCommandEntity)
    private readonly commandRepo: Repository<DeviceRemoteCommandEntity>,
    @InjectRepository(DeviceSimProfileEntity)
    private readonly simRepo: Repository<DeviceSimProfileEntity>,
    @InjectRepository(DeviceSecurityAlertEntity)
    private readonly alertRepo: Repository<DeviceSecurityAlertEntity>,
  ) {}

  async expireStaleSessions(deviceId: string, now: Date): Promise<void> {
    const active = await this.sessionRepo.find({
      where: { deviceId, status: MonitoringSessionStatus.ACTIVE },
    });
    const toExpire = active.filter((s) => s.expiresAt.getTime() <= now.getTime());
    if (toExpire.length === 0) return;
    await Promise.all(
      toExpire.map((s) =>
        this.sessionRepo.update(
          { id: s.id },
          { status: MonitoringSessionStatus.EXPIRED, endedAt: now },
        ),
      ),
    );
  }

  createSession(
    input: CreateMonitoringSessionInput,
  ): Promise<MonitoringSessionEntity> {
    return this.sessionRepo.save(
      this.sessionRepo.create({
        ...input,
        status: MonitoringSessionStatus.ACTIVE,
        endedAt: null,
      }),
    );
  }

  findSessionById(
    deviceId: string,
    sessionId: string,
  ): Promise<MonitoringSessionEntity | null> {
    return this.sessionRepo.findOne({ where: { id: sessionId, deviceId } });
  }

  async stopSession(
    deviceId: string,
    sessionId: string,
    endedAt: Date,
  ): Promise<MonitoringSessionEntity | null> {
    await this.sessionRepo.update(
      { id: sessionId, deviceId },
      { status: MonitoringSessionStatus.STOPPED, endedAt },
    );
    return this.findSessionById(deviceId, sessionId);
  }

  listSessionsByDeviceId(
    deviceId: string,
    limit = 20,
  ): Promise<MonitoringSessionEntity[]> {
    return this.sessionRepo.find({
      where: { deviceId },
      order: { startedAt: 'DESC' },
      take: limit,
    });
  }

  createMediaCapture(
    input: CreateMediaCaptureInput,
  ): Promise<DeviceMediaCaptureEntity> {
    return this.mediaRepo.save(this.mediaRepo.create(input));
  }

  findMediaCaptureById(
    deviceId: string,
    captureId: string,
  ): Promise<DeviceMediaCaptureEntity | null> {
    return this.mediaRepo.findOne({ where: { id: captureId, deviceId } });
  }

  listMediaCapturesByDeviceId(
    deviceId: string,
    limit = 30,
  ): Promise<DeviceMediaCaptureEntity[]> {
    return this.mediaRepo.find({
      where: { deviceId },
      order: { capturedAt: 'DESC' },
      take: limit,
    });
  }

  async deleteMediaCaptureById(
    deviceId: string,
    captureId: string,
  ): Promise<boolean> {
    const res = await this.mediaRepo.delete({ id: captureId, deviceId });
    return (res.affected ?? 0) > 0;
  }

  createRemoteCommand(
    input: CreateRemoteCommandInput,
  ): Promise<DeviceRemoteCommandEntity> {
    return this.commandRepo.save(
      this.commandRepo.create({
        ...input,
        status: RemoteCommandStatus.PENDING,
        acknowledgedAt: null,
        executedAt: null,
        failureReason: null,
      }),
    );
  }

  findCommandById(
    deviceId: string,
    commandId: string,
  ): Promise<DeviceRemoteCommandEntity | null> {
    return this.commandRepo.findOne({ where: { id: commandId, deviceId } });
  }

  listCommandsByDeviceId(
    deviceId: string,
    limit = 30,
  ): Promise<DeviceRemoteCommandEntity[]> {
    return this.commandRepo.find({
      where: { deviceId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  listPendingCommandsForAgent(
    deviceId: string,
  ): Promise<DeviceRemoteCommandEntity[]> {
    return this.commandRepo.find({
      where: {
        deviceId,
        status: In([
          RemoteCommandStatus.PENDING,
          RemoteCommandStatus.DELIVERED,
        ]),
      },
      order: { createdAt: 'ASC' },
    });
  }

  async updateRemoteCommand(
    deviceId: string,
    commandId: string,
    updates: Partial<
      Pick<
        DeviceRemoteCommandEntity,
        'status' | 'acknowledgedAt' | 'executedAt' | 'failureReason'
      >
    >,
  ): Promise<DeviceRemoteCommandEntity | null> {
    await this.commandRepo.update({ id: commandId, deviceId }, updates);
    return this.findCommandById(deviceId, commandId);
  }

  findSimProfileBySlot(
    deviceId: string,
    simSlotIndex: number,
  ): Promise<DeviceSimProfileEntity | null> {
    return this.simRepo.findOne({ where: { deviceId, simSlotIndex } });
  }

  listSimProfilesByDeviceId(deviceId: string): Promise<DeviceSimProfileEntity[]> {
    return this.simRepo.find({
      where: { deviceId },
      order: { simSlotIndex: 'ASC' },
    });
  }

  async upsertSimProfile(
    input: UpsertSimProfileInput,
  ): Promise<DeviceSimProfileEntity> {
    const existing = await this.findSimProfileBySlot(
      input.deviceId,
      input.simSlotIndex,
    );
    if (existing) {
      await this.simRepo.update(
        { id: existing.id },
        {
          carrierName: input.carrierName,
          countryIso: input.countryIso,
          iccidMasked: input.iccidMasked,
          simFingerprintSha256: input.simFingerprintSha256,
          simState: input.simState,
          changeDetectedCount: input.changeDetectedCount,
          lastChangedAt: input.lastChangedAt,
          lastReportedAt: input.lastReportedAt,
        },
      );
      const refreshed = await this.findSimProfileBySlot(
        input.deviceId,
        input.simSlotIndex,
      );
      return refreshed ?? existing;
    }
    return this.simRepo.save(this.simRepo.create(input));
  }

  createSecurityAlert(
    input: CreateSecurityAlertInput,
  ): Promise<DeviceSecurityAlertEntity> {
    return this.alertRepo.save(
      this.alertRepo.create({
        ...input,
        status: SecurityAlertStatus.OPEN,
        acknowledgedAt: null,
        resolvedAt: null,
      }),
    );
  }

  findAlertById(
    deviceId: string,
    alertId: string,
  ): Promise<DeviceSecurityAlertEntity | null> {
    return this.alertRepo.findOne({ where: { id: alertId, deviceId } });
  }

  findRecentOpenAlertByType(
    deviceId: string,
    alertType: SecurityAlertType,
    since: Date,
  ): Promise<DeviceSecurityAlertEntity | null> {
    return this.alertRepo.findOne({
      where: {
        deviceId,
        alertType,
        status: SecurityAlertStatus.OPEN,
        createdAt: MoreThan(since),
      },
      order: { createdAt: 'DESC' },
    });
  }

  listAlertsByDeviceId(
    deviceId: string,
    limit = 40,
  ): Promise<DeviceSecurityAlertEntity[]> {
    return this.alertRepo.find({
      where: { deviceId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  async updateAlertStatus(
    deviceId: string,
    alertId: string,
    updates: Partial<
      Pick<
        DeviceSecurityAlertEntity,
        'status' | 'acknowledgedAt' | 'resolvedAt'
      >
    >,
  ): Promise<DeviceSecurityAlertEntity | null> {
    await this.alertRepo.update({ id: alertId, deviceId }, updates);
    return this.findAlertById(deviceId, alertId);
  }
}
