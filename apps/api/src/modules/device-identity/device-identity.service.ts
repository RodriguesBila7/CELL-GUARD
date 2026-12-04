import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  DeviceBusinessStatus,
  DeviceConnectivityStatus,
  DeviceIdentifierType,
  DeviceKeyAlgorithm,
  DeviceKeyStatus,
  DevicePlatform,
  EnrollmentStatus,
  EnrollmentType,
} from '@mobiguard/shared-types';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import {
  AuthConfigService,
  parseDurationToSeconds,
} from '../auth/services/auth-config.service';
import { DevicesRepository } from '../devices/devices.repository';
import { DeviceEntity } from '../devices/entities/device.entity';
import { DeviceAccessPolicy } from '../devices/policies/device-access.policy';
import { DeviceIdentityRepository } from './device-identity.repository';
import {
  DeviceChallengeResponseDto,
  DeviceIdentifierSummaryDto,
  DeviceKeyResponseDto,
  DeviceVerificationResponseDto,
} from './dto/device-identity-response.dto';
import { ProvisionDeviceKeyDto } from './dto/provision-device-key.dto';
import { VerifyDeviceChallengeDto } from './dto/verify-device-challenge.dto';
import { DeviceEnrollmentEntity } from './entities/device-enrollment.entity';
import { DeviceSignatureService } from './services/device-signature.service';
import {
  IdentifierCryptoService,
  ProtectedIdentifierPayload,
} from './services/identifier-crypto.service';

export interface HardwareIdentifiersInput {
  imei?: string | null;
  serialNumber?: string | null;
  platform?: DevicePlatform;
  brand?: string;
}

export interface DeviceClientMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

const MAX_CHALLENGE_SKEW_MS = 300_000;

@Injectable()
export class DeviceIdentityService {
  private readonly deviceAccessExpiresInSeconds: number;
  private readonly challengeTtlSeconds: number;

  constructor(
    private readonly identityRepository: DeviceIdentityRepository,
    private readonly devicesRepository: DevicesRepository,
    private readonly deviceAccessPolicy: DeviceAccessPolicy,
    private readonly identifierCrypto: IdentifierCryptoService,
    private readonly signatureService: DeviceSignatureService,
    private readonly jwtService: JwtService,
    private readonly authConfig: AuthConfigService,
    private readonly auditService: AuditService,
    configService: ConfigService,
  ) {
    this.deviceAccessExpiresInSeconds = parseDurationToSeconds(
      configService.get<string>('DEVICE_ACCESS_EXPIRES_IN', '1h'),
      3600,
    );
    this.challengeTtlSeconds = configService.get<number>(
      'DEVICE_CHALLENGE_TTL_SECONDS',
      120,
    );
  }

  async prepareHardwareIdentifiers(
    input: HardwareIdentifiersInput,
    options: { excludeDeviceId?: string } = {},
  ): Promise<ProtectedIdentifierPayload[]> {
    const protectedPayloads: ProtectedIdentifierPayload[] = [];
    const normalizedImei = this.identifierCrypto.normalizeAndValidateImei(
      input.imei,
    );
    const normalizedSerial = this.identifierCrypto.normalizeSerialNumber(
      input.serialNumber,
      { platform: input.platform, brand: input.brand },
    );

    if (normalizedImei) {
      protectedPayloads.push(
        this.identifierCrypto.protectIdentifier(
          DeviceIdentifierType.IMEI,
          normalizedImei,
        ),
      );
    }

    if (normalizedSerial) {
      protectedPayloads.push(
        this.identifierCrypto.protectIdentifier(
          DeviceIdentifierType.SERIAL_NUMBER,
          normalizedSerial,
        ),
      );
    }

    for (const payload of protectedPayloads) {
      const existing =
        await this.identityRepository.findActiveIdentifierByLookupHash(
          payload.lookupHash,
        );
      if (existing && existing.deviceId !== options.excludeDeviceId) {
        throw new ConflictException(
          `${payload.identifierType} is already registered to another active device`,
        );
      }
    }

    return protectedPayloads;
  }

  validatePublicKeyInput(
    publicKeyPem: string,
    algorithm: DeviceKeyAlgorithm,
  ): { canonicalPem: string; fingerprintSha256: string } {
    return this.signatureService.validateAndNormalizePublicKey(
      publicKeyPem,
      algorithm,
    );
  }

  async savePreparedIdentifiers(
    deviceId: string,
    payloads: ProtectedIdentifierPayload[],
  ): Promise<DeviceIdentifierSummaryDto[]> {
    const saved: DeviceIdentifierSummaryDto[] = [];
    for (const payload of payloads) {
      const entity = await this.identityRepository.saveIdentifier(
        deviceId,
        payload,
      );
      saved.push(DeviceIdentifierSummaryDto.fromEntity(entity));
    }
    return saved;
  }

  async upsertDeviceIdentifiers(
    deviceId: string,
    payloads: ProtectedIdentifierPayload[],
  ): Promise<string[]> {
    if (payloads.length === 0) {
      return [];
    }

    const currentActive =
      await this.identityRepository.findActiveIdentifiersByDeviceId(deviceId);
    const updatedTypes: string[] = [];

    for (const payload of payloads) {
      const existingSameType = currentActive.find(
        (item) => item.identifierType === payload.identifierType,
      );
      if (existingSameType?.lookupHash === payload.lookupHash) {
        continue;
      }
      if (existingSameType) {
        await this.identityRepository.deactivateIdentifiersForDeviceByType(
          deviceId,
          payload.identifierType,
        );
      }
      await this.identityRepository.saveIdentifier(deviceId, payload);
      updatedTypes.push(payload.identifierType);
    }

    return updatedTypes;
  }

  async createInitialEnrollment(
    deviceId: string,
    enrollmentType: EnrollmentType,
    enterpriseReference?: string | null,
  ): Promise<DeviceEnrollmentEntity> {
    const isConsumer = enrollmentType === EnrollmentType.CONSUMER;
    return this.identityRepository.createEnrollment({
      deviceId,
      enrollmentType,
      status: isConsumer ? EnrollmentStatus.ENROLLED : EnrollmentStatus.PENDING,
      enterpriseReference: enterpriseReference ?? null,
      enrolledAt: isConsumer ? new Date() : null,
    });
  }

  async getDeviceIdentitySnapshot(deviceId: string): Promise<{
    identifiers: DeviceIdentifierSummaryDto[];
    activeKey: DeviceKeyResponseDto | null;
    enrollment: DeviceEnrollmentEntity | null;
  }> {
    const [identifierEntities, keys, enrollment] = await Promise.all([
      this.identityRepository.findActiveIdentifiersByDeviceId(deviceId),
      this.identityRepository.findKeysByDeviceId(deviceId),
      this.identityRepository.findLatestEnrollmentByDeviceId(deviceId),
    ]);

    const activeKeyEntity =
      keys.find((key) => key.status === DeviceKeyStatus.ACTIVE) ?? null;

    return {
      identifiers: identifierEntities.map(DeviceIdentifierSummaryDto.fromEntity),
      activeKey: activeKeyEntity
        ? DeviceKeyResponseDto.fromEntity(activeKeyEntity)
        : null,
      enrollment,
    };
  }

  async provisionDeviceKey(
    deviceId: string,
    actor: AuthenticatedUser,
    dto: ProvisionDeviceKeyDto,
    options: { skipOwnershipCheck?: boolean } = {},
  ): Promise<DeviceKeyResponseDto> {
    const device = await this.requireManageableDevice(
      deviceId,
      actor,
      options.skipOwnershipCheck ?? false,
    );

    if (device.businessStatus === DeviceBusinessStatus.UNLINKED) {
      throw new ConflictException(
        'Cannot provision keys for an unlinked device',
      );
    }

    const { canonicalPem, fingerprintSha256 } =
      this.signatureService.validateAndNormalizePublicKey(
        dto.publicKeyPem,
        dto.algorithm,
      );

    const existingKeys =
      await this.identityRepository.findKeysByDeviceId(deviceId);
    const maxVersion = existingKeys.reduce(
      (max, item) => (item.keyVersion > max ? item.keyVersion : max),
      0,
    );
    const nextVersion = maxVersion + 1;

    if (existingKeys.some((k) => k.status === DeviceKeyStatus.ACTIVE)) {
      await this.identityRepository.markActiveKeysRotated(deviceId);
    }

    const createdKey = await this.identityRepository.createKey({
      deviceId,
      keyVersion: nextVersion,
      algorithm: dto.algorithm,
      publicKeyPem: canonicalPem,
      fingerprintSha256,
    });

    if (
      device.businessStatus === DeviceBusinessStatus.PENDING &&
      device.trackingConsent
    ) {
      await this.devicesRepository.updateDevice(device.id, {
        businessStatus: DeviceBusinessStatus.ACTIVE,
      });
    }

    const eventType =
      nextVersion === 1 ? 'DEVICE_KEY_PROVISIONED' : 'DEVICE_KEY_ROTATED';

    await Promise.all([
      this.devicesRepository.recordEvent({
        deviceId: device.id,
        eventType,
        actorUserId: actor.sub,
        payload: {
          keyId: createdKey.id,
          keyVersion: createdKey.keyVersion,
          algorithm: createdKey.algorithm,
          fingerprintSha256,
        },
      }),
      this.auditService.record({
        actorUserId: actor.sub,
        action: eventType,
        resourceType: 'device_key',
        resourceId: createdKey.id,
        metadata: {
          deviceId: device.id,
          keyVersion: createdKey.keyVersion,
        },
      }),
    ]);

    return DeviceKeyResponseDto.fromEntity(createdKey);
  }

  async listDeviceKeys(
    deviceId: string,
    actor: AuthenticatedUser,
  ): Promise<DeviceKeyResponseDto[]> {
    const device = await this.devicesRepository.findById(deviceId);
    if (!device) {
      throw new NotFoundException('Device not found');
    }
    this.deviceAccessPolicy.assertCanRead(actor, device);

    const keys = await this.identityRepository.findKeysByDeviceId(deviceId);
    return keys.map(DeviceKeyResponseDto.fromEntity);
  }

  async revokeDeviceKey(
    deviceId: string,
    keyId: string,
    actor: AuthenticatedUser,
  ): Promise<DeviceKeyResponseDto> {
    const device = await this.requireManageableDevice(deviceId, actor, false);
    const key = await this.identityRepository.findKeyById(keyId);
    if (!key || key.deviceId !== device.id) {
      throw new NotFoundException('Device key not found');
    }
    if (key.status === DeviceKeyStatus.REVOKED) {
      throw new ConflictException('Device key is already revoked');
    }

    const now = new Date();
    await this.identityRepository.revokeKey(key.id, now);
    key.status = DeviceKeyStatus.REVOKED;
    key.revokedAt = now;

    await Promise.all([
      this.devicesRepository.recordEvent({
        deviceId: device.id,
        eventType: 'DEVICE_KEY_REVOKED',
        actorUserId: actor.sub,
        payload: { keyId: key.id, keyVersion: key.keyVersion },
      }),
      this.auditService.record({
        actorUserId: actor.sub,
        action: 'DEVICE_KEY_REVOKED',
        resourceType: 'device_key',
        resourceId: key.id,
        metadata: { deviceId: device.id, keyVersion: key.keyVersion },
      }),
    ]);

    return DeviceKeyResponseDto.fromEntity(key);
  }

  async createChallenge(deviceId: string): Promise<DeviceChallengeResponseDto> {
    const device = await this.devicesRepository.findById(deviceId);
    if (!device) {
      throw new NotFoundException('Device not found');
    }
    if (
      device.businessStatus === DeviceBusinessStatus.UNLINKED ||
      device.businessStatus === DeviceBusinessStatus.SUSPENDED
    ) {
      throw new ForbiddenException('Device is not eligible for authentication');
    }

    const nonce = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + this.challengeTtlSeconds * 1000);

    await this.identityRepository.createChallenge({
      deviceId: device.id,
      nonce,
      expiresAt,
    });

    return {
      deviceId: device.id,
      deviceCode: device.deviceCode,
      nonce,
      expiresAt,
      challengeFormat:
        'mobiguard:v1:<deviceCode>:<keyVersion>:<nonce>:<timestamp>',
    };
  }

  async verifyChallenge(
    deviceId: string,
    dto: VerifyDeviceChallengeDto,
    meta: DeviceClientMeta,
  ): Promise<DeviceVerificationResponseDto> {
    const device = await this.devicesRepository.findById(deviceId);
    if (!device) {
      throw new NotFoundException('Device not found');
    }
    if (
      device.businessStatus === DeviceBusinessStatus.UNLINKED ||
      device.businessStatus === DeviceBusinessStatus.SUSPENDED
    ) {
      throw new ForbiddenException('Device is not eligible for authentication');
    }

    const parsedTimestamp = Date.parse(dto.timestamp);
    if (
      Number.isNaN(parsedTimestamp) ||
      Math.abs(Date.now() - parsedTimestamp) > MAX_CHALLENGE_SKEW_MS
    ) {
      throw new BadRequestException(
        'Challenge timestamp is invalid or outside allowed clock skew window',
      );
    }

    const challenge = await this.identityRepository.findChallenge(
      device.id,
      dto.nonce,
    );
    const now = new Date();
    if (
      !challenge ||
      challenge.consumedAt !== null ||
      challenge.expiresAt.getTime() <= now.getTime()
    ) {
      throw new UnauthorizedException('Invalid or expired verification challenge');
    }

    // Consume the challenge immediately to guarantee single-use anti-replay protection.
    await this.identityRepository.markChallengeConsumed(challenge.id, now);

    const activeKey =
      await this.identityRepository.findActiveKeyByDeviceAndVersion(
        device.id,
        dto.keyVersion,
      );
    if (!activeKey) {
      await this.recordFailedIdentityCheck(device, dto.keyVersion, meta, 'key_unavailable');
      throw new UnauthorizedException('Device key is missing or inactive');
    }

    const payload = this.signatureService.buildCanonicalChallengePayload(
      device.deviceCode,
      dto.keyVersion,
      dto.nonce,
      dto.timestamp,
    );

    const signatureValid = this.signatureService.verifyChallengeSignature({
      publicKeyPem: activeKey.publicKeyPem,
      payload,
      signatureBase64: dto.signature,
    });

    if (!signatureValid) {
      await this.recordFailedIdentityCheck(device, dto.keyVersion, meta, 'invalid_signature');
      throw new UnauthorizedException('Device cryptographic signature invalid');
    }

    const nextBusinessStatus =
      device.businessStatus === DeviceBusinessStatus.PENDING &&
      device.trackingConsent
        ? DeviceBusinessStatus.ACTIVE
        : device.businessStatus;

    await Promise.all([
      this.identityRepository.touchKeyLastVerified(activeKey.id, now),
      this.devicesRepository.updateDevice(device.id, {
        connectivityStatus: DeviceConnectivityStatus.ONLINE,
        lastSeenAt: now,
        businessStatus: nextBusinessStatus,
      }),
      this.devicesRepository.recordEvent({
        deviceId: device.id,
        eventType: 'DEVICE_IDENTITY_VERIFIED',
        actorUserId: device.ownerUserId,
        payload: { keyVersion: activeKey.keyVersion },
      }),
      this.auditService.record({
        actorUserId: device.ownerUserId,
        action: 'DEVICE_IDENTITY_VERIFIED',
        resourceType: 'device',
        resourceId: device.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { keyVersion: activeKey.keyVersion },
      }),
    ]);

    const deviceAccessToken = await this.jwtService.signAsync(
      {
        sub: device.id,
        deviceCode: device.deviceCode,
        ownerUserId: device.ownerUserId,
        keyVersion: activeKey.keyVersion,
        tokenType: 'device',
      },
      {
        secret: this.authConfig.accessSecret,
        expiresIn: this.deviceAccessExpiresInSeconds,
      },
    );

    return {
      verified: true,
      deviceId: device.id,
      deviceCode: device.deviceCode,
      keyVersion: activeKey.keyVersion,
      businessStatus: nextBusinessStatus,
      connectivityStatus: DeviceConnectivityStatus.ONLINE,
      deviceAccessToken,
      tokenType: 'Bearer',
      expiresInSeconds: this.deviceAccessExpiresInSeconds,
    };
  }

  async isKeyVersionActive(
    deviceId: string,
    keyVersion: number,
  ): Promise<boolean> {
    const key = await this.identityRepository.findActiveKeyByDeviceAndVersion(
      deviceId,
      keyVersion,
    );
    return key !== null;
  }

  async cleanupForUnlink(deviceId: string): Promise<void> {
    const now = new Date();
    await Promise.all([
      this.identityRepository.revokeAllDeviceKeys(deviceId, now),
      this.identityRepository.deactivateIdentifiersForDevice(deviceId),
    ]);
  }

  private async requireManageableDevice(
    deviceId: string,
    actor: AuthenticatedUser,
    skipOwnershipCheck: boolean,
  ): Promise<DeviceEntity> {
    const device = await this.devicesRepository.findById(deviceId);
    if (!device) {
      throw new NotFoundException('Device not found');
    }
    if (!skipOwnershipCheck) {
      this.deviceAccessPolicy.assertCanManage(actor, device);
    }
    return device;
  }

  private async recordFailedIdentityCheck(
    device: DeviceEntity,
    keyVersion: number,
    meta: DeviceClientMeta,
    reason: string,
  ): Promise<void> {
    await Promise.all([
      this.devicesRepository.recordEvent({
        deviceId: device.id,
        eventType: 'DEVICE_IDENTITY_CHALLENGE_FAILED',
        payload: { keyVersion, reason },
      }),
      this.auditService.record({
        actorUserId: device.ownerUserId,
        action: 'DEVICE_IDENTITY_CHALLENGE_FAILED',
        resourceType: 'device',
        resourceId: device.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { keyVersion, reason },
      }),
    ]);
  }
}
