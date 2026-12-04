import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  DeviceIdentifierType,
  DeviceKeyAlgorithm,
  DeviceKeyStatus,
  EnrollmentStatus,
  EnrollmentType,
} from '@mobiguard/shared-types';
import { DeviceChallengeEntity } from './entities/device-challenge.entity';
import { DeviceEnrollmentEntity } from './entities/device-enrollment.entity';
import { DeviceIdentifierEntity } from './entities/device-identifier.entity';
import { DeviceKeyEntity } from './entities/device-key.entity';
import { ProtectedIdentifierPayload } from './services/identifier-crypto.service';

@Injectable()
export class DeviceIdentityRepository {
  constructor(
    @InjectRepository(DeviceIdentifierEntity)
    private readonly identifierRepo: Repository<DeviceIdentifierEntity>,
    @InjectRepository(DeviceKeyEntity)
    private readonly keyRepo: Repository<DeviceKeyEntity>,
    @InjectRepository(DeviceChallengeEntity)
    private readonly challengeRepo: Repository<DeviceChallengeEntity>,
    @InjectRepository(DeviceEnrollmentEntity)
    private readonly enrollmentRepo: Repository<DeviceEnrollmentEntity>,
  ) {}

  findActiveIdentifierByLookupHash(
    lookupHash: string,
  ): Promise<DeviceIdentifierEntity | null> {
    return this.identifierRepo.findOne({
      where: { lookupHash, isActive: true },
    });
  }

  findActiveIdentifiersByDeviceId(
    deviceId: string,
  ): Promise<DeviceIdentifierEntity[]> {
    return this.identifierRepo.find({
      where: { deviceId, isActive: true },
      order: { identifierType: 'ASC' },
    });
  }

  async saveIdentifier(
    deviceId: string,
    payload: ProtectedIdentifierPayload,
  ): Promise<DeviceIdentifierEntity> {
    const entity = this.identifierRepo.create({
      deviceId,
      identifierType: payload.identifierType,
      encryptedValue: payload.encryptedValue,
      lookupHash: payload.lookupHash,
      maskedValue: payload.maskedValue,
      isActive: true,
    });
    return this.identifierRepo.save(entity);
  }

  async deactivateIdentifiersForDevice(deviceId: string): Promise<void> {
    await this.identifierRepo.update(
      { deviceId, isActive: true },
      { isActive: false },
    );
  }

  async deactivateIdentifiersForDeviceByType(
    deviceId: string,
    identifierType: DeviceIdentifierType,
  ): Promise<void> {
    await this.identifierRepo.update(
      { deviceId, identifierType, isActive: true },
      { isActive: false },
    );
  }

  findKeysByDeviceId(deviceId: string): Promise<DeviceKeyEntity[]> {
    return this.keyRepo.find({
      where: { deviceId },
      order: { keyVersion: 'DESC' },
    });
  }

  findKeyById(id: string): Promise<DeviceKeyEntity | null> {
    return this.keyRepo.findOne({ where: { id } });
  }

  findActiveKeyByDeviceAndVersion(
    deviceId: string,
    keyVersion: number,
  ): Promise<DeviceKeyEntity | null> {
    return this.keyRepo.findOne({
      where: { deviceId, keyVersion, status: DeviceKeyStatus.ACTIVE },
    });
  }

  async createKey(input: {
    deviceId: string;
    keyVersion: number;
    algorithm: DeviceKeyAlgorithm;
    publicKeyPem: string;
    fingerprintSha256: string;
  }): Promise<DeviceKeyEntity> {
    const entity = this.keyRepo.create({
      deviceId: input.deviceId,
      keyVersion: input.keyVersion,
      algorithm: input.algorithm,
      publicKeyPem: input.publicKeyPem,
      fingerprintSha256: input.fingerprintSha256,
      status: DeviceKeyStatus.ACTIVE,
    });
    return this.keyRepo.save(entity);
  }

  async markActiveKeysRotated(deviceId: string): Promise<void> {
    await this.keyRepo.update(
      { deviceId, status: DeviceKeyStatus.ACTIVE },
      { status: DeviceKeyStatus.ROTATED },
    );
  }

  async revokeKey(keyId: string, revokedAt: Date): Promise<void> {
    await this.keyRepo.update(
      { id: keyId },
      { status: DeviceKeyStatus.REVOKED, revokedAt },
    );
  }

  async revokeAllDeviceKeys(deviceId: string, revokedAt: Date): Promise<void> {
    await this.keyRepo.update(
      { deviceId, status: DeviceKeyStatus.ACTIVE },
      { status: DeviceKeyStatus.REVOKED, revokedAt },
    );
    await this.keyRepo.update(
      { deviceId, status: DeviceKeyStatus.ROTATED },
      { status: DeviceKeyStatus.REVOKED, revokedAt },
    );
  }

  async touchKeyLastVerified(keyId: string, verifiedAt: Date): Promise<void> {
    await this.keyRepo.update({ id: keyId }, { lastVerifiedAt: verifiedAt });
  }

  async createChallenge(input: {
    deviceId: string;
    nonce: string;
    expiresAt: Date;
  }): Promise<DeviceChallengeEntity> {
    const entity = this.challengeRepo.create(input);
    return this.challengeRepo.save(entity);
  }

  findChallenge(
    deviceId: string,
    nonce: string,
  ): Promise<DeviceChallengeEntity | null> {
    return this.challengeRepo.findOne({ where: { deviceId, nonce } });
  }

  async markChallengeConsumed(id: string, consumedAt: Date): Promise<void> {
    await this.challengeRepo.update({ id }, { consumedAt });
  }

  async createEnrollment(input: {
    deviceId: string;
    enrollmentType: EnrollmentType;
    status: EnrollmentStatus;
    enterpriseReference?: string | null;
    enrolledAt?: Date | null;
  }): Promise<DeviceEnrollmentEntity> {
    const entity = this.enrollmentRepo.create({
      deviceId: input.deviceId,
      enrollmentType: input.enrollmentType,
      status: input.status,
      enterpriseReference: input.enterpriseReference ?? null,
      enrolledAt: input.enrolledAt ?? null,
    });
    return this.enrollmentRepo.save(entity);
  }

  findLatestEnrollmentByDeviceId(
    deviceId: string,
  ): Promise<DeviceEnrollmentEntity | null> {
    return this.enrollmentRepo.findOne({
      where: { deviceId },
      order: { createdAt: 'DESC' },
    });
  }
}
