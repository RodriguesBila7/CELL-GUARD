import { ConflictException, ForbiddenException } from '@nestjs/common';
import {
  DeviceBusinessStatus,
  DeviceConnectivityStatus,
  RecoveryCaseStatus,
  TrackingProfile,
  UserRole,
  UserStatus,
} from '@mobiguard/shared-types';
import { AuditService } from '../../audit/audit.service';
import { AuthenticatedUser } from '../../auth/interfaces/authenticated-user.interface';
import { DevicesRepository } from '../../devices/devices.repository';
import { DeviceEntity } from '../../devices/entities/device.entity';
import { LocationsGateway } from '../../locations/locations.gateway';
import { LocationsRepository } from '../../locations/locations.repository';
import { RecoveryCaseEntity } from '../entities/recovery-case.entity';
import { TheftReportEntity } from '../entities/theft-report.entity';
import { RecoveryRepository } from '../recovery.repository';
import { RecoveryService } from '../recovery.service';

describe('RecoveryService', () => {
  let recoveryRepository: jest.Mocked<RecoveryRepository>;
  let devicesRepository: jest.Mocked<DevicesRepository>;
  let locationsRepository: jest.Mocked<LocationsRepository>;
  let locationsGateway: jest.Mocked<LocationsGateway>;
  let auditService: jest.Mocked<AuditService>;
  let recoveryService: RecoveryService;

  const owner: AuthenticatedUser = {
    sub: 'owner-1',
    phoneNumber: '+258841234567',
    role: UserRole.OWNER,
    status: UserStatus.ACTIVE,
  };
  const otherOwner: AuthenticatedUser = {
    sub: 'owner-2',
    phoneNumber: '+258849999999',
    role: UserRole.OWNER,
    status: UserStatus.ACTIVE,
  };

  beforeEach(() => {
    recoveryRepository = {
      createTheftReport: jest.fn(),
      findReportById: jest.fn(),
      createRecoveryCase: jest.fn(),
      findActiveCaseByDeviceId: jest.fn().mockResolvedValue(null),
      findCaseById: jest.fn(),
      updateRecoveryCase: jest.fn(),
      findPaginatedCases: jest.fn(),
    } as unknown as jest.Mocked<RecoveryRepository>;

    devicesRepository = {
      findById: jest.fn().mockResolvedValue({
        id: 'device-1',
        deviceCode: 'MG-11223344',
        ownerUserId: 'owner-1',
        businessStatus: DeviceBusinessStatus.ACTIVE,
        connectivityStatus: DeviceConnectivityStatus.ONLINE,
      } as DeviceEntity),
      updateDevice: jest.fn().mockResolvedValue({}),
      recordEvent: jest.fn().mockResolvedValue({}),
      findEventsByDeviceId: jest.fn(),
    } as unknown as jest.Mocked<DevicesRepository>;

    locationsRepository = {
      findPermissionStatusByDeviceId: jest.fn().mockResolvedValue({
        consentGranted: true,
        foregroundPermissionGranted: true,
        backgroundPermissionGranted: true,
        gpsEnabled: true,
        connectionType: null,
        trackingProfile: TrackingProfile.NORMAL,
      }),
      upsertPermissionStatus: jest.fn().mockResolvedValue({}),
      findHistory: jest.fn(),
    } as unknown as jest.Mocked<LocationsRepository>;

    locationsGateway = {
      emitRecoveryCaseEvent: jest.fn(),
    } as unknown as jest.Mocked<LocationsGateway>;

    auditService = {
      record: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<AuditService>;

    recoveryService = new RecoveryService(
      recoveryRepository,
      devicesRepository,
      new (jest.requireActual('../../devices/policies/device-access.policy').DeviceAccessPolicy)(),
      locationsRepository,
      locationsGateway,
      auditService,
    );
  });

  it('opens recovery case, sets device to STOLEN, switches tracking profile to RECOVERY, and emits event', async () => {
    recoveryRepository.createTheftReport.mockResolvedValue({
      id: 'report-1',
      reporterUserId: 'owner-1',
      incidentAt: new Date(),
      description: 'Stolen phone',
      lastKnownLocationNote: null,
      policeReportReference: null,
      createdAt: new Date(),
    } as TheftReportEntity);

    recoveryRepository.createRecoveryCase.mockResolvedValue({
      id: 'case-1',
      caseNumber: 'RC-12345678',
      deviceId: 'device-1',
      ownerUserId: 'owner-1',
      theftReportId: 'report-1',
      status: RecoveryCaseStatus.OPEN,
      assignedOperatorUserId: null,
      notes: null,
      openedAt: new Date(),
      closedAt: null,
    } as RecoveryCaseEntity);

    const res = await recoveryService.reportTheft(owner, {
      deviceId: 'device-1',
      incidentAt: new Date().toISOString(),
      description: 'Stolen near Zimpeto',
    });

    expect(res.status).toBe(RecoveryCaseStatus.OPEN);
    expect(devicesRepository.updateDevice).toHaveBeenCalledWith('device-1', {
      businessStatus: DeviceBusinessStatus.STOLEN,
    });
    expect(locationsRepository.upsertPermissionStatus).toHaveBeenCalledWith(
      expect.objectContaining({ trackingProfile: TrackingProfile.RECOVERY }),
    );
    expect(locationsGateway.emitRecoveryCaseEvent).toHaveBeenCalledWith(
      'recovery.case.created',
      'owner-1',
      'device-1',
      expect.any(Object),
    );
  });

  it('prevents non-owners from reporting theft on another user device', async () => {
    await expect(
      recoveryService.reportTheft(otherOwner, {
        deviceId: 'device-1',
        incidentAt: new Date().toISOString(),
        description: 'Unauthorized report',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('prevents duplicate open recovery cases for the same device', async () => {
    recoveryRepository.findActiveCaseByDeviceId.mockResolvedValue({
      id: 'existing-case',
    } as RecoveryCaseEntity);

    await expect(
      recoveryService.reportTheft(owner, {
        deviceId: 'device-1',
        incidentAt: new Date().toISOString(),
        description: 'Duplicate theft report',
      }),
    ).rejects.toThrow(ConflictException);
  });
});
