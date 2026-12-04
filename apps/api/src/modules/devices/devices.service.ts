import { randomBytes } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DeviceBusinessStatus,
  DeviceConnectivityStatus,
  EnrollmentType,
  findCatalogModel,
} from '@mobiguard/shared-types';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import {
  DeviceClientMeta,
  DeviceIdentityService,
} from '../device-identity/device-identity.service';
import { DeviceVerificationResponseDto } from '../device-identity/dto/device-identity-response.dto';
import { VerifyDeviceChallengeDto } from '../device-identity/dto/verify-device-challenge.dto';
import { DevicesRepository } from './devices.repository';
import {
  DeviceEventResponseDto,
  DeviceResponseDto,
  PaginatedDeviceEventsResponseDto,
  PaginatedDevicesResponseDto,
} from './dto/device-response.dto';
import {
  ListDeviceEventsQueryDto,
  ListDevicesQueryDto,
} from './dto/list-devices-query.dto';
import { RegisterDeviceDto } from './dto/register-device.dto';
import { UpdateDeviceDto } from './dto/update-device.dto';
import { DeviceEntity } from './entities/device.entity';
import { DeviceAccessPolicy } from './policies/device-access.policy';

@Injectable()
export class DevicesService {
  constructor(
    private readonly devicesRepository: DevicesRepository,
    private readonly deviceAccessPolicy: DeviceAccessPolicy,
    private readonly deviceIdentityService: DeviceIdentityService,
    private readonly auditService: AuditService,
  ) {}

  async registerDevice(
    actor: AuthenticatedUser,
    dto: RegisterDeviceDto,
    meta: DeviceClientMeta,
  ): Promise<DeviceResponseDto> {
    if (
      dto.enrollmentType !== EnrollmentType.CONSUMER &&
      !this.deviceAccessPolicy.isAdmin(actor.role)
    ) {
      throw new ForbiddenException(
        'Enterprise device enrollment requires administrator privileges',
      );
    }

    // Validate identifiers and optional public key before creating the device record.
    const preparedIdentifiers =
      await this.deviceIdentityService.prepareHardwareIdentifiers({
        imei: dto.imei,
        serialNumber: dto.serialNumber,
        platform: dto.platform,
        brand: dto.brand,
      });

    if (dto.publicKeyPem) {
      this.deviceIdentityService.validatePublicKeyInput(
        dto.publicKeyPem,
        dto.keyAlgorithm,
      );
    }

    const deviceCode = await this.generateUniqueDeviceCode();
    const now = new Date();
    const hasInitialKey = Boolean(dto.publicKeyPem);
    const businessStatus =
      dto.trackingConsent && hasInitialKey
        ? DeviceBusinessStatus.ACTIVE
        : DeviceBusinessStatus.PENDING;

    const brand = dto.brand.trim();
    const model = dto.model.trim();
    const networkGeneration =
      dto.networkGeneration ??
      findCatalogModel(dto.platform, brand, model)?.network ??
      null;

    const device = await this.devicesRepository.createAndSave({
      deviceCode,
      ownerUserId: actor.sub,
      nickname: dto.nickname?.trim() || null,
      brand,
      model,
      platform: dto.platform,
      osVersion: dto.osVersion?.trim() || null,
      networkGeneration,
      appVersion: dto.appVersion?.trim() || null,
      businessStatus,
      connectivityStatus: DeviceConnectivityStatus.OFFLINE,
      enrollmentType: dto.enrollmentType,
      trackingConsent: dto.trackingConsent,
      trackingConsentAt: dto.trackingConsent ? now : null,
    });

    const identifiers = await this.deviceIdentityService.savePreparedIdentifiers(
      device.id,
      preparedIdentifiers,
    );

    const enrollment = await this.deviceIdentityService.createInitialEnrollment(
      device.id,
      dto.enrollmentType,
      dto.enterpriseReference,
    );

    let activeKey = null;
    if (dto.publicKeyPem) {
      activeKey = await this.deviceIdentityService.provisionDeviceKey(
        device.id,
        actor,
        {
          algorithm: dto.keyAlgorithm,
          publicKeyPem: dto.publicKeyPem,
        },
        { skipOwnershipCheck: true },
      );
    }

    await Promise.all([
      this.devicesRepository.recordEvent({
        deviceId: device.id,
        eventType: 'DEVICE_REGISTERED',
        actorUserId: actor.sub,
        payload: {
          deviceCode: device.deviceCode,
          platform: device.platform,
          networkGeneration: device.networkGeneration,
          enrollmentType: device.enrollmentType,
          trackingConsent: device.trackingConsent,
          hasInitialKey,
        },
      }),
      this.auditService.record({
        actorUserId: actor.sub,
        action: 'DEVICE_REGISTERED',
        resourceType: 'device',
        resourceId: device.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          deviceCode: device.deviceCode,
          enrollmentType: device.enrollmentType,
        },
      }),
    ]);

    return DeviceResponseDto.fromEntity(device, {
      identifiers,
      activeKey,
      enrollment,
    });
  }

  async listDevices(
    actor: AuthenticatedUser,
    query: ListDevicesQueryDto,
  ): Promise<PaginatedDevicesResponseDto> {
    const canViewAll = this.deviceAccessPolicy.isSupportOrAdmin(actor.role);
    const scopedOwnerId = canViewAll ? query.ownerUserId : actor.sub;

    const { items, total } = await this.devicesRepository.findPaginated({
      ownerUserId: scopedOwnerId,
      businessStatus: query.businessStatus,
      connectivityStatus: query.connectivityStatus,
      includeUnlinked: canViewAll ? query.includeUnlinked : false,
      page: query.page,
      limit: query.limit,
    });

    const enriched = await Promise.all(
      items.map(async (device) => {
        const identity =
          await this.deviceIdentityService.getDeviceIdentitySnapshot(device.id);
        return DeviceResponseDto.fromEntity(device, identity);
      }),
    );

    return {
      items: enriched,
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  async getDeviceById(
    actor: AuthenticatedUser,
    deviceId: string,
  ): Promise<DeviceResponseDto> {
    const device = await this.requireDevice(deviceId);
    this.deviceAccessPolicy.assertCanRead(actor, device);

    const identity =
      await this.deviceIdentityService.getDeviceIdentitySnapshot(device.id);
    return DeviceResponseDto.fromEntity(device, identity);
  }

  async updateDevice(
    actor: AuthenticatedUser,
    deviceId: string,
    dto: UpdateDeviceDto,
    meta: DeviceClientMeta,
  ): Promise<DeviceResponseDto> {
    const device = await this.requireDevice(deviceId);
    this.deviceAccessPolicy.assertCanManage(actor, device);

    if (device.businessStatus === DeviceBusinessStatus.UNLINKED) {
      throw new ConflictException('Cannot update an unlinked device');
    }

    const updates: Partial<DeviceEntity> = {};
    if (dto.nickname !== undefined) {
      updates.nickname = dto.nickname === null ? null : dto.nickname.trim();
    }
    if (dto.osVersion !== undefined) {
      updates.osVersion = dto.osVersion.trim();
    }
    if (dto.appVersion !== undefined) {
      updates.appVersion = dto.appVersion.trim();
    }

    const effectiveConsent =
      dto.trackingConsent !== undefined
        ? dto.trackingConsent
        : device.trackingConsent;

    if (dto.trackingConsent !== undefined) {
      if (
        !dto.trackingConsent &&
        (device.businessStatus === DeviceBusinessStatus.STOLEN ||
          device.businessStatus === DeviceBusinessStatus.RECOVERY_IN_PROGRESS)
      ) {
        throw new ConflictException(
          'Cannot revoke tracking consent while a recovery incident is open; close recovery or unlink instead',
        );
      }

      updates.trackingConsent = dto.trackingConsent;
      updates.trackingConsentAt = dto.trackingConsent ? new Date() : null;
      if (!dto.trackingConsent && device.businessStatus === DeviceBusinessStatus.ACTIVE) {
        updates.businessStatus = DeviceBusinessStatus.PENDING;
      } else if (
        dto.trackingConsent &&
        device.businessStatus === DeviceBusinessStatus.PENDING
      ) {
        const snapshot =
          await this.deviceIdentityService.getDeviceIdentitySnapshot(device.id);
        if (snapshot.activeKey) {
          updates.businessStatus = DeviceBusinessStatus.ACTIVE;
        }
      }
    }

    if (dto.protectionEnabled !== undefined) {
      if (
        dto.protectionEnabled &&
        !effectiveConsent
      ) {
        throw new ConflictException(
          'Tracking consent must be granted before enabling active protection',
        );
      }

      const candidateStatus = updates.businessStatus ?? device.businessStatus;
      if (
        dto.protectionEnabled &&
        candidateStatus === DeviceBusinessStatus.ACTIVE
      ) {
        updates.businessStatus = DeviceBusinessStatus.PROTECTION_ENABLED;
      } else if (
        !dto.protectionEnabled &&
        candidateStatus === DeviceBusinessStatus.PROTECTION_ENABLED
      ) {
        updates.businessStatus = DeviceBusinessStatus.ACTIVE;
      }
    }

    const hasIdentifierUpdates =
      dto.imei !== undefined || dto.serialNumber !== undefined;
    let updatedIdentifierTypes: string[] = [];
    if (hasIdentifierUpdates) {
      const prepared =
        await this.deviceIdentityService.prepareHardwareIdentifiers(
          {
            imei: dto.imei,
            serialNumber: dto.serialNumber,
            platform: device.platform,
            brand: device.brand,
          },
          { excludeDeviceId: device.id },
        );
      updatedIdentifierTypes =
        await this.deviceIdentityService.upsertDeviceIdentifiers(
          device.id,
          prepared,
        );
    }

    const updated =
      Object.keys(updates).length > 0
        ? await this.devicesRepository.updateDevice(device.id, updates)
        : device;

    const finalDevice = updated ?? device;
    const auditedFields = [
      ...Object.keys(updates),
      ...updatedIdentifierTypes.map((type) => `identifier:${type}`),
    ];

    await Promise.all([
      this.devicesRepository.recordEvent({
        deviceId: finalDevice.id,
        eventType: 'DEVICE_UPDATED',
        actorUserId: actor.sub,
        payload: { updatedFields: auditedFields },
      }),
      this.auditService.record({
        actorUserId: actor.sub,
        action: 'DEVICE_UPDATED',
        resourceType: 'device',
        resourceId: finalDevice.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { updatedFields: auditedFields },
      }),
    ]);

    const identity =
      await this.deviceIdentityService.getDeviceIdentitySnapshot(finalDevice.id);
    return DeviceResponseDto.fromEntity(finalDevice, identity);
  }

  async unlinkDevice(
    actor: AuthenticatedUser,
    deviceId: string,
    meta: DeviceClientMeta,
  ): Promise<DeviceResponseDto> {
    const device = await this.requireDevice(deviceId);
    this.deviceAccessPolicy.assertCanManage(actor, device);

    if (device.businessStatus === DeviceBusinessStatus.UNLINKED) {
      throw new ConflictException('Device is already unlinked');
    }

    await this.deviceIdentityService.cleanupForUnlink(device.id);

    const now = new Date();
    const updated = await this.devicesRepository.updateDevice(device.id, {
      businessStatus: DeviceBusinessStatus.UNLINKED,
      connectivityStatus: DeviceConnectivityStatus.OFFLINE,
      trackingConsent: false,
      unlinkedAt: now,
    });

    const finalDevice = updated ?? device;

    await Promise.all([
      this.devicesRepository.recordEvent({
        deviceId: finalDevice.id,
        eventType: 'DEVICE_UNLINKED',
        actorUserId: actor.sub,
      }),
      this.auditService.record({
        actorUserId: actor.sub,
        action: 'DEVICE_UNLINKED',
        resourceType: 'device',
        resourceId: finalDevice.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      }),
    ]);

    const identity =
      await this.deviceIdentityService.getDeviceIdentitySnapshot(finalDevice.id);
    return DeviceResponseDto.fromEntity(finalDevice, identity);
  }

  verifyDeviceIdentity(
    deviceId: string,
    dto: VerifyDeviceChallengeDto,
    meta: DeviceClientMeta,
  ): Promise<DeviceVerificationResponseDto> {
    return this.deviceIdentityService.verifyChallenge(deviceId, dto, meta);
  }

  async listDeviceEvents(
    actor: AuthenticatedUser,
    deviceId: string,
    query: ListDeviceEventsQueryDto,
  ): Promise<PaginatedDeviceEventsResponseDto> {
    const device = await this.requireDevice(deviceId);
    this.deviceAccessPolicy.assertCanRead(actor, device);

    const { items, total } = await this.devicesRepository.findEventsByDeviceId(
      device.id,
      query.page,
      query.limit,
    );

    return {
      items: items.map(DeviceEventResponseDto.fromEntity),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  private async requireDevice(deviceId: string): Promise<DeviceEntity> {
    const device = await this.devicesRepository.findById(deviceId);
    if (!device) {
      throw new NotFoundException('Device not found');
    }
    return device;
  }

  private async generateUniqueDeviceCode(): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate = `MG-${randomBytes(4).toString('hex').toUpperCase()}`;
      const existing =
        await this.devicesRepository.findByDeviceCode(candidate);
      if (!existing) {
        return candidate;
      }
    }
    return `MG-${randomBytes(6).toString('hex').toUpperCase()}`;
  }
}
