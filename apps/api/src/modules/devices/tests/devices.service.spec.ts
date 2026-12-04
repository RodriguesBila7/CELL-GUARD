import { ForbiddenException } from '@nestjs/common';
import {
  DeviceBusinessStatus,
  DeviceConnectivityStatus,
  DeviceKeyAlgorithm,
  DevicePlatform,
  EnrollmentStatus,
  EnrollmentType,
  UserRole,
  UserStatus,
} from '@mobiguard/shared-types';
import { AuditService } from '../../audit/audit.service';
import { AuthenticatedUser } from '../../auth/interfaces/authenticated-user.interface';
import { DeviceIdentityService } from '../../device-identity/device-identity.service';
import { DeviceEnrollmentEntity } from '../../device-identity/entities/device-enrollment.entity';
import { DevicesRepository } from '../devices.repository';
import { DevicesService } from '../devices.service';
import { DeviceEntity } from '../entities/device.entity';
import { DeviceAccessPolicy } from '../policies/device-access.policy';

describe('DevicesService', () => {
  let devicesRepository: jest.Mocked<DevicesRepository>;
  let deviceIdentityService: jest.Mocked<DeviceIdentityService>;
  let auditService: jest.Mocked<AuditService>;
  let devicesService: DevicesService;

  const owner: AuthenticatedUser = {
    sub: 'owner-1',
    phoneNumber: '+258841234567',
    role: UserRole.OWNER,
    status: UserStatus.ACTIVE,
  };
  const meta = { ipAddress: '127.0.0.1', userAgent: 'jest' };

  beforeEach(() => {
    devicesRepository = {
      findById: jest.fn(),
      findByDeviceCode: jest.fn().mockResolvedValue(null),
      createAndSave: jest.fn(),
      updateDevice: jest.fn(),
      findPaginated: jest.fn(),
      recordEvent: jest.fn().mockResolvedValue({}),
      findEventsByDeviceId: jest.fn(),
    } as unknown as jest.Mocked<DevicesRepository>;

    deviceIdentityService = {
      prepareHardwareIdentifiers: jest.fn().mockResolvedValue([]),
      validatePublicKeyInput: jest.fn(),
      savePreparedIdentifiers: jest.fn().mockResolvedValue([]),
      createInitialEnrollment: jest.fn().mockResolvedValue({
        enrollmentType: EnrollmentType.CONSUMER,
        status: EnrollmentStatus.ENROLLED,
        enrolledAt: new Date(),
      } as DeviceEnrollmentEntity),
      getDeviceIdentitySnapshot: jest.fn().mockResolvedValue({
        identifiers: [],
        activeKey: null,
        enrollment: null,
      }),
      provisionDeviceKey: jest.fn(),
      cleanupForUnlink: jest.fn().mockResolvedValue(undefined),
      verifyChallenge: jest.fn(),
    } as unknown as jest.Mocked<DeviceIdentityService>;

    auditService = {
      record: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<AuditService>;

    devicesService = new DevicesService(
      devicesRepository,
      new DeviceAccessPolicy(),
      deviceIdentityService,
      auditService,
    );
  });

  it('registers consumer device without IMEI in PENDING status when no key is provisioned yet', async () => {
    devicesRepository.createAndSave.mockImplementation(async (input) => ({
      ...input,
      id: 'device-1',
      lastSeenAt: null,
      unlinkedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    }) as DeviceEntity);

    const result = await devicesService.registerDevice(
      owner,
      {
        brand: 'Samsung',
        model: 'Galaxy A55',
        platform: DevicePlatform.ANDROID,
        enrollmentType: EnrollmentType.CONSUMER,
        trackingConsent: true,
        imei: 'RESTRICTED',
        keyAlgorithm: DeviceKeyAlgorithm.ECDSA_P256,
      },
      meta,
    );

    expect(result.deviceCode.startsWith('MG-')).toBe(true);
    expect(result.networkGeneration).toBe('5G');
    expect(result.businessStatus).toBe(DeviceBusinessStatus.PENDING);
    expect(result.connectivityStatus).toBe(DeviceConnectivityStatus.OFFLINE);
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DEVICE_REGISTERED' }),
    );
  });

  it('registers iOS and Redmi catalog devices with automatic 4G/5G network detection', async () => {
    devicesRepository.createAndSave.mockImplementation(async (input) => ({
      ...input,
      networkGeneration: input.networkGeneration ?? null,
      id: 'device-ios-1',
      lastSeenAt: null,
      unlinkedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    }) as DeviceEntity);

    const iosResult = await devicesService.registerDevice(
      owner,
      {
        brand: 'Apple',
        model: 'iPhone 15 Pro Max',
        platform: DevicePlatform.IOS,
        osVersion: 'iOS 18',
        enrollmentType: EnrollmentType.CONSUMER,
        trackingConsent: true,
        keyAlgorithm: DeviceKeyAlgorithm.ECDSA_P256,
      },
      meta,
    );

    expect(iosResult.platform).toBe(DevicePlatform.IOS);
    expect(iosResult.networkGeneration).toBe('5G');

    const redmiResult = await devicesService.registerDevice(
      owner,
      {
        brand: 'Redmi',
        model: 'Redmi 14C (4G)',
        platform: DevicePlatform.ANDROID,
        osVersion: 'Android 14',
        enrollmentType: EnrollmentType.CONSUMER,
        trackingConsent: true,
        keyAlgorithm: DeviceKeyAlgorithm.ECDSA_P256,
      },
      meta,
    );

    expect(redmiResult.networkGeneration).toBe('4G');
  });

  it('forbids non-admin users from registering ZERO_TOUCH devices', async () => {
    await expect(
      devicesService.registerDevice(
        owner,
        {
          brand: 'Motorola',
          model: 'G35',
          platform: DevicePlatform.ANDROID,
          enrollmentType: EnrollmentType.ZERO_TOUCH,
          trackingConsent: true,
          keyAlgorithm: DeviceKeyAlgorithm.ECDSA_P256,
        },
        meta,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('scopes listDevices strictly to authenticated ownerId for standard owners', async () => {
    devicesRepository.findPaginated.mockResolvedValue({ items: [], total: 0 });

    await devicesService.listDevices(owner, {
      page: 1,
      limit: 20,
      ownerUserId: 'another-owner',
      includeUnlinked: true,
    });

    expect(devicesRepository.findPaginated).toHaveBeenCalledWith(
      expect.objectContaining({
        ownerUserId: 'owner-1',
        includeUnlinked: false,
      }),
    );
  });
});
