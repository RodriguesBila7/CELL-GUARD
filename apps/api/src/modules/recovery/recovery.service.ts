import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DeviceBusinessStatus,
  RecoveryCaseStatus,
  TrackingProfile,
} from '@mobiguard/shared-types';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { DevicesRepository } from '../devices/devices.repository';
import { DeviceAccessPolicy } from '../devices/policies/device-access.policy';
import { LocationsGateway } from '../locations/locations.gateway';
import { LocationsRepository } from '../locations/locations.repository';
import {
  CloseRecoveryCaseDto,
  CreateTheftReportDto,
  ListRecoveryCasesQueryDto,
  RecoveryCaseResponseDto,
  UpdateRecoveryCaseDto,
} from './dto/recovery.dto';
import { RecoveryCaseEntity } from './entities/recovery-case.entity';
import { RecoveryRepository } from './recovery.repository';

@Injectable()
export class RecoveryService {
  constructor(
    private readonly recoveryRepository: RecoveryRepository,
    private readonly devicesRepository: DevicesRepository,
    private readonly deviceAccessPolicy: DeviceAccessPolicy,
    private readonly locationsRepository: LocationsRepository,
    private readonly locationsGateway: LocationsGateway,
    private readonly auditService: AuditService,
  ) {}

  async reportTheft(
    actor: AuthenticatedUser,
    dto: CreateTheftReportDto,
  ): Promise<RecoveryCaseResponseDto> {
    const device = await this.devicesRepository.findById(dto.deviceId);
    if (!device) {
      throw new NotFoundException('Device not found');
    }
    this.deviceAccessPolicy.assertCanManage(actor, device);

    if (
      device.businessStatus === DeviceBusinessStatus.UNLINKED ||
      device.businessStatus === DeviceBusinessStatus.SUSPENDED
    ) {
      throw new ConflictException(
        'Cannot open recovery case for an unlinked or suspended device',
      );
    }

    const existingCase =
      await this.recoveryRepository.findActiveCaseByDeviceId(device.id);
    if (existingCase) {
      throw new ConflictException(
        'An active recovery case is already open for this device',
      );
    }

    const incidentAt = new Date(dto.incidentAt);
    if (Number.isNaN(incidentAt.getTime())) {
      throw new BadRequestException('Invalid incidentAt timestamp');
    }

    const report = await this.recoveryRepository.createTheftReport({
      deviceId: device.id,
      reporterUserId: actor.sub,
      incidentAt,
      description: dto.description.trim(),
      lastKnownLocationNote: dto.lastKnownLocationNote?.trim() || null,
      policeReportReference: dto.policeReportReference?.trim() || null,
    });

    const caseNumber = `RC-${randomBytes(4).toString('hex').toUpperCase()}`;
    const recoveryCase = await this.recoveryRepository.createRecoveryCase({
      caseNumber,
      deviceId: device.id,
      ownerUserId: device.ownerUserId,
      theftReportId: report.id,
      notes: null,
    });

    await this.devicesRepository.updateDevice(device.id, {
      businessStatus: DeviceBusinessStatus.STOLEN,
    });

    const existingPerm =
      await this.locationsRepository.findPermissionStatusByDeviceId(device.id);
    if (existingPerm) {
      await this.locationsRepository.upsertPermissionStatus({
        deviceId: device.id,
        consentGranted: existingPerm.consentGranted,
        foregroundPermissionGranted: existingPerm.foregroundPermissionGranted,
        backgroundPermissionGranted: existingPerm.backgroundPermissionGranted,
        gpsEnabled: existingPerm.gpsEnabled,
        connectionType: existingPerm.connectionType,
        trackingProfile: TrackingProfile.RECOVERY,
        lastStatusAt: new Date(),
      });
    }

    await Promise.all([
      this.devicesRepository.recordEvent({
        deviceId: device.id,
        eventType: 'DEVICE_REPORTED_STOLEN',
        actorUserId: actor.sub,
        payload: {
          caseId: recoveryCase.id,
          caseNumber: recoveryCase.caseNumber,
          incidentAt: incidentAt.toISOString(),
        },
      }),
      this.auditService.record({
        actorUserId: actor.sub,
        action: 'RECOVERY_THEFT_REPORTED',
        resourceType: 'recovery_case',
        resourceId: recoveryCase.id,
        metadata: {
          deviceId: device.id,
          caseNumber: recoveryCase.caseNumber,
        },
      }),
    ]);

    const response = RecoveryCaseResponseDto.fromEntity(recoveryCase, {
      deviceCode: device.deviceCode,
      deviceBusinessStatus: DeviceBusinessStatus.STOLEN,
      deviceConnectivityStatus: device.connectivityStatus,
      theftReport: report,
    });

    this.locationsGateway.emitRecoveryCaseEvent(
      'recovery.case.created',
      device.ownerUserId,
      device.id,
      response,
    );

    return response;
  }

  async listCases(
    actor: AuthenticatedUser,
    query: ListRecoveryCasesQueryDto,
  ) {
    const canViewAll = this.deviceAccessPolicy.isSupportOrAdmin(actor.role);
    const { items, total } = await this.recoveryRepository.findPaginatedCases({
      ownerUserId: canViewAll ? undefined : actor.sub,
      status: query.status,
      page: query.page,
      limit: query.limit,
    });

    return {
      items: items.map((item) => RecoveryCaseResponseDto.fromEntity(item)),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  async getCaseById(
    actor: AuthenticatedUser,
    caseId: string,
  ): Promise<RecoveryCaseResponseDto> {
    const recoveryCase = await this.requireReadableCase(actor, caseId);
    return RecoveryCaseResponseDto.fromEntity(recoveryCase);
  }

  async updateCase(
    actor: AuthenticatedUser,
    caseId: string,
    dto: UpdateRecoveryCaseDto,
  ): Promise<RecoveryCaseResponseDto> {
    const recoveryCase = await this.requireManageableCase(actor, caseId);
    if (
      recoveryCase.status === RecoveryCaseStatus.RECOVERED ||
      recoveryCase.status === RecoveryCaseStatus.CLOSED_UNRECOVERED
    ) {
      throw new ConflictException('Cannot modify a closed recovery case');
    }

    if (
      dto.assignedOperatorUserId &&
      !this.deviceAccessPolicy.isSupportOrAdmin(actor.role)
    ) {
      throw new ForbiddenException(
        'Only support or administrator roles can assign operators',
      );
    }

    const nextStatus = dto.status ?? recoveryCase.status;
    if (
      nextStatus !== RecoveryCaseStatus.OPEN &&
      nextStatus !== RecoveryCaseStatus.IN_PROGRESS
    ) {
      throw new BadRequestException(
        'Use the close endpoint to resolve or close a recovery case',
      );
    }

    const updated = await this.recoveryRepository.updateRecoveryCase(
      recoveryCase.id,
      {
        status: nextStatus,
        ...(dto.notes !== undefined ? { notes: dto.notes.trim() } : {}),
        ...(dto.assignedOperatorUserId !== undefined
          ? { assignedOperatorUserId: dto.assignedOperatorUserId }
          : {}),
      },
    );

    if (nextStatus === RecoveryCaseStatus.IN_PROGRESS) {
      await this.devicesRepository.updateDevice(recoveryCase.deviceId, {
        businessStatus: DeviceBusinessStatus.RECOVERY_IN_PROGRESS,
      });
    }

    await this.auditService.record({
      actorUserId: actor.sub,
      action: 'RECOVERY_CASE_UPDATED',
      resourceType: 'recovery_case',
      resourceId: recoveryCase.id,
      metadata: { status: nextStatus },
    });

    const finalEntity = updated ?? recoveryCase;
    const response = RecoveryCaseResponseDto.fromEntity(finalEntity);
    this.locationsGateway.emitRecoveryCaseEvent(
      'recovery.case.updated',
      finalEntity.ownerUserId,
      finalEntity.deviceId,
      response,
    );
    return response;
  }

  async closeCase(
    actor: AuthenticatedUser,
    caseId: string,
    dto: CloseRecoveryCaseDto,
  ): Promise<RecoveryCaseResponseDto> {
    const recoveryCase = await this.requireManageableCase(actor, caseId);
    if (
      recoveryCase.status === RecoveryCaseStatus.RECOVERED ||
      recoveryCase.status === RecoveryCaseStatus.CLOSED_UNRECOVERED
    ) {
      throw new ConflictException('Recovery case is already closed');
    }

    const now = new Date();
    const updated = await this.recoveryRepository.updateRecoveryCase(
      recoveryCase.id,
      {
        status: dto.resolution,
        closedAt: now,
        ...(dto.notes !== undefined ? { notes: dto.notes.trim() } : {}),
      },
    );

    const nextDeviceStatus =
      dto.resolution === RecoveryCaseStatus.RECOVERED
        ? DeviceBusinessStatus.RECOVERED
        : DeviceBusinessStatus.ACTIVE;

    await this.devicesRepository.updateDevice(recoveryCase.deviceId, {
      businessStatus: nextDeviceStatus,
    });

    const existingPerm =
      await this.locationsRepository.findPermissionStatusByDeviceId(
        recoveryCase.deviceId,
      );
    if (existingPerm) {
      await this.locationsRepository.upsertPermissionStatus({
        deviceId: recoveryCase.deviceId,
        consentGranted: existingPerm.consentGranted,
        foregroundPermissionGranted: existingPerm.foregroundPermissionGranted,
        backgroundPermissionGranted: existingPerm.backgroundPermissionGranted,
        gpsEnabled: existingPerm.gpsEnabled,
        connectionType: existingPerm.connectionType,
        trackingProfile: TrackingProfile.NORMAL,
        lastStatusAt: now,
      });
    }

    await Promise.all([
      this.devicesRepository.recordEvent({
        deviceId: recoveryCase.deviceId,
        eventType: 'RECOVERY_CASE_CLOSED',
        actorUserId: actor.sub,
        payload: {
          caseId: recoveryCase.id,
          resolution: dto.resolution,
        },
      }),
      this.auditService.record({
        actorUserId: actor.sub,
        action: 'RECOVERY_CASE_CLOSED',
        resourceType: 'recovery_case',
        resourceId: recoveryCase.id,
        metadata: { resolution: dto.resolution },
      }),
    ]);

    const finalEntity = updated ?? recoveryCase;
    const response = RecoveryCaseResponseDto.fromEntity(finalEntity, {
      deviceBusinessStatus: nextDeviceStatus,
    });
    this.locationsGateway.emitRecoveryCaseEvent(
      'recovery.case.updated',
      finalEntity.ownerUserId,
      finalEntity.deviceId,
      response,
    );
    return response;
  }

  async generateChronologicalReport(actor: AuthenticatedUser, caseId: string) {
    const recoveryCase = await this.requireReadableCase(actor, caseId);
    const [device, locations, events, permission] = await Promise.all([
      this.devicesRepository.findById(recoveryCase.deviceId),
      this.locationsRepository.findHistory({
        deviceId: recoveryCase.deviceId,
        page: 1,
        limit: 50,
      }),
      this.devicesRepository.findEventsByDeviceId(recoveryCase.deviceId, 1, 50),
      this.locationsRepository.findPermissionStatusByDeviceId(
        recoveryCase.deviceId,
      ),
    ]);

    await this.auditService.record({
      actorUserId: actor.sub,
      action: 'RECOVERY_REPORT_GENERATED',
      resourceType: 'recovery_case',
      resourceId: recoveryCase.id,
    });

    return {
      generatedAt: new Date().toISOString(),
      case: RecoveryCaseResponseDto.fromEntity(recoveryCase),
      device: device
        ? {
            id: device.id,
            deviceCode: device.deviceCode,
            brand: device.brand,
            model: device.model,
            platform: device.platform,
            businessStatus: device.businessStatus,
            connectivityStatus: device.connectivityStatus,
            trackingConsent: device.trackingConsent,
            lastSeenAt: device.lastSeenAt,
          }
        : null,
      locationStatus: permission
        ? {
            gpsEnabled: permission.gpsEnabled,
            foregroundPermissionGranted: permission.foregroundPermissionGranted,
            backgroundPermissionGranted: permission.backgroundPermissionGranted,
            lastStatusAt: permission.lastStatusAt,
          }
        : null,
      authorizedLocations: locations.items.map((loc) => ({
        latitude: loc.latitude,
        longitude: loc.longitude,
        accuracyMeters: loc.accuracyMeters,
        connectionType: loc.connectionType,
        recordedAt: loc.recordedAt,
        receivedAt: loc.receivedAt,
      })),
      eventsTimeline: events.items.map((evt) => ({
        eventType: evt.eventType,
        payload: evt.payload,
        createdAt: evt.createdAt,
      })),
    };
  }

  private async requireReadableCase(
    actor: AuthenticatedUser,
    caseId: string,
  ): Promise<RecoveryCaseEntity> {
    const recoveryCase = await this.recoveryRepository.findCaseById(caseId);
    if (!recoveryCase) {
      throw new NotFoundException('Recovery case not found');
    }
    if (
      recoveryCase.ownerUserId !== actor.sub &&
      !this.deviceAccessPolicy.isSupportOrAdmin(actor.role)
    ) {
      throw new ForbiddenException(
        'You do not have permission to view this recovery case',
      );
    }
    return recoveryCase;
  }

  private async requireManageableCase(
    actor: AuthenticatedUser,
    caseId: string,
  ): Promise<RecoveryCaseEntity> {
    const recoveryCase = await this.recoveryRepository.findCaseById(caseId);
    if (!recoveryCase) {
      throw new NotFoundException('Recovery case not found');
    }
    if (
      recoveryCase.ownerUserId !== actor.sub &&
      !this.deviceAccessPolicy.isSupportOrAdmin(actor.role)
    ) {
      throw new ForbiddenException(
        'You do not have permission to manage this recovery case',
      );
    }
    return recoveryCase;
  }
}
