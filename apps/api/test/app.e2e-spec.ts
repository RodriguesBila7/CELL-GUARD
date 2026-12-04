import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { io as createSocketClient } from 'socket.io-client';
import request from 'supertest';
import { DataSource } from 'typeorm';
import {
  BillingCycle,
  CameraLens,
  ConnectionType,
  DeviceBusinessStatus,
  DeviceConnectivityStatus,
  DeviceIdentifierType,
  DeviceKeyAlgorithm,
  DeviceKeyStatus,
  DevicePlatform,
  EnrollmentStatus,
  EnrollmentType,
  MediaCaptureType,
  MonitoringSessionStatus,
  MonitoringSessionType,
  PaymentProvider,
  PaymentStatus,
  RecoveryCaseStatus,
  RemoteCommandStatus,
  RemoteCommandType,
  SecurityAlertStatus,
  SecurityAlertType,
  SubscriptionPlanTier,
  SubscriptionStatus,
  TrackingProfile,
  UserRole,
  UserStatus,
} from '@mobiguard/shared-types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { RedisService } from '../src/database/redis.service';
import { AuditRepository } from '../src/modules/audit/audit.repository';
import { AuthRepository } from '../src/modules/auth/auth.repository';
import {
  OtpPurpose,
  PhoneVerificationEntity,
} from '../src/modules/auth/entities/phone-verification.entity';
import { RefreshTokenEntity } from '../src/modules/auth/entities/refresh-token.entity';
import {
  OTP_DISPATCHER,
  OtpDispatchPayload,
} from '../src/modules/auth/services/otp-dispatcher.service';
import { DeviceIdentityRepository } from '../src/modules/device-identity/device-identity.repository';
import { DeviceChallengeEntity } from '../src/modules/device-identity/entities/device-challenge.entity';
import { DeviceEnrollmentEntity } from '../src/modules/device-identity/entities/device-enrollment.entity';
import { DeviceIdentifierEntity } from '../src/modules/device-identity/entities/device-identifier.entity';
import { DeviceKeyEntity } from '../src/modules/device-identity/entities/device-key.entity';
import { ProtectedIdentifierPayload } from '../src/modules/device-identity/services/identifier-crypto.service';
import { DevicesRepository } from '../src/modules/devices/devices.repository';
import { DeviceEventEntity } from '../src/modules/devices/entities/device-event.entity';
import { DeviceEntity } from '../src/modules/devices/entities/device.entity';
import { DeviceLocationEntity } from '../src/modules/locations/entities/device-location.entity';
import { LocationPermissionEntity } from '../src/modules/locations/entities/location-permission.entity';
import {
  CreateLocationInput,
  LocationsRepository,
  UpsertLocationStatusInput,
} from '../src/modules/locations/locations.repository';
import { DeviceMediaCaptureEntity } from '../src/modules/monitoring/entities/device-media-capture.entity';
import { DeviceRemoteCommandEntity } from '../src/modules/monitoring/entities/device-remote-command.entity';
import { DeviceSecurityAlertEntity } from '../src/modules/monitoring/entities/device-security-alert.entity';
import { DeviceSimProfileEntity } from '../src/modules/monitoring/entities/device-sim-profile.entity';
import { MonitoringSessionEntity } from '../src/modules/monitoring/entities/monitoring-session.entity';
import {
  CreateMediaCaptureInput,
  CreateMonitoringSessionInput,
  CreateRemoteCommandInput,
  CreateSecurityAlertInput,
  MonitoringRepository,
  UpsertSimProfileInput,
} from '../src/modules/monitoring/monitoring.repository';
import { RecoveryCaseEntity } from '../src/modules/recovery/entities/recovery-case.entity';
import { TheftReportEntity } from '../src/modules/recovery/entities/theft-report.entity';
import { RecoveryRepository } from '../src/modules/recovery/recovery.repository';
import { PaymentEntity } from '../src/modules/subscriptions/entities/payment.entity';
import { PlanEntity } from '../src/modules/subscriptions/entities/plan.entity';
import { SubscriptionEntity } from '../src/modules/subscriptions/entities/subscription.entity';
import { PaymentWebhookVerifier } from '../src/modules/subscriptions/services/payment-webhook.verifier';
import { SubscriptionsRepository } from '../src/modules/subscriptions/subscriptions.repository';
import { UserEntity } from '../src/modules/users/entities/user.entity';
import { UsersRepository } from '../src/modules/users/users.repository';

describe('MobiGuard API Full Platform (e2e)', () => {
  let app: INestApplication;
  let serverUrl: string;
  const usersStore = new Map<string, UserEntity>();
  const refreshTokensStore = new Map<string, RefreshTokenEntity>();
  const verificationsStore: PhoneVerificationEntity[] = [];
  const devicesStore = new Map<string, DeviceEntity>();
  const deviceEventsStore: DeviceEventEntity[] = [];
  const deviceIdentifiersStore: DeviceIdentifierEntity[] = [];
  const deviceKeysStore: DeviceKeyEntity[] = [];
  const deviceChallengesStore: DeviceChallengeEntity[] = [];
  const deviceEnrollmentsStore: DeviceEnrollmentEntity[] = [];
  const deviceLocationsStore: DeviceLocationEntity[] = [];
  const locationPermissionsStore = new Map<string, LocationPermissionEntity>();
  const theftReportsStore = new Map<string, TheftReportEntity>();
  const recoveryCasesStore = new Map<string, RecoveryCaseEntity>();
  const monitoringSessionsStore: MonitoringSessionEntity[] = [];
  const mediaCapturesStore: DeviceMediaCaptureEntity[] = [];
  const remoteCommandsStore: DeviceRemoteCommandEntity[] = [];
  const simProfilesStore: DeviceSimProfileEntity[] = [];
  const securityAlertsStore: DeviceSecurityAlertEntity[] = [];
  const plansStore: PlanEntity[] = [
    {
      id: randomUUID(),
      tier: SubscriptionPlanTier.FREE,
      name: 'MobiGuard Free',
      description: '1 dispositivo',
      monthlyPriceMzn: 0,
      annualPriceMzn: 0,
      maxDevices: 1,
      historyDays: 7,
      includesRecoveryCenter: false,
      isPublicCheckout: true,
      isActive: true,
      createdAt: new Date(),
    },
    {
      id: randomUUID(),
      tier: SubscriptionPlanTier.PREMIUM,
      name: 'MobiGuard Premium',
      description: 'Até 3 dispositivos',
      monthlyPriceMzn: 200,
      annualPriceMzn: 2000,
      maxDevices: 3,
      historyDays: 90,
      includesRecoveryCenter: true,
      isPublicCheckout: true,
      isActive: true,
      createdAt: new Date(),
    },
  ];
  const subscriptionsStore = new Map<string, SubscriptionEntity>();
  const paymentsStore = new Map<string, PaymentEntity>();
  const auditEntries: Array<{ action: string; resourceType: string }> = [];
  const dispatchedOtps: OtpDispatchPayload[] = [];

  const mockDataSource = {
    isInitialized: true,
    entityMetadatas: [],
    options: { type: 'postgres' },
    query: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    destroy: jest.fn().mockResolvedValue(undefined),
    getRepository: jest.fn(() => ({})),
  };

  const mockRedisService = {
    ping: jest.fn().mockResolvedValue({ ok: true, latencyMs: 1 }),
    setJson: jest.fn().mockResolvedValue(undefined),
    getJson: jest.fn().mockResolvedValue(null),
    del: jest.fn().mockResolvedValue(undefined),
  };

  const inMemoryUsersRepo = {
    findById: async (id: string) => usersStore.get(id) ?? null,
    findByPhone: async (phoneNumber: string) =>
      [...usersStore.values()].find((u) => u.phoneNumber === phoneNumber) ??
      null,
    findByPhoneWithPassword: async (phoneNumber: string) =>
      [...usersStore.values()].find((u) => u.phoneNumber === phoneNumber) ??
      null,
    findByEmail: async (email: string) =>
      [...usersStore.values()].find((u) => u.email === email) ?? null,
    createAndSave: async (input: {
      fullName: string;
      phoneNumber: string;
      email: string | null;
      passwordHash: string;
      role?: UserRole;
      status?: UserStatus;
    }) => {
      const now = new Date();
      const user: UserEntity = {
        id: randomUUID(),
        fullName: input.fullName,
        phoneNumber: input.phoneNumber,
        email: input.email,
        passwordHash: input.passwordHash,
        role: input.role ?? UserRole.OWNER,
        status: input.status ?? UserStatus.PENDING_VERIFICATION,
        phoneVerifiedAt: null,
        lastLoginAt: null,
        createdAt: now,
        updatedAt: now,
      };
      usersStore.set(user.id, user);
      return user;
    },
    markPhoneVerified: async (id: string, verifiedAt: Date) => {
      const user = usersStore.get(id);
      if (user) {
        user.phoneVerifiedAt = verifiedAt;
        user.status = UserStatus.ACTIVE;
        user.updatedAt = new Date();
      }
    },
    updateLastLogin: async (id: string, at: Date) => {
      const user = usersStore.get(id);
      if (user) {
        user.lastLoginAt = at;
      }
    },
    updatePasswordHash: async (id: string, passwordHash: string) => {
      const user = usersStore.get(id);
      if (user) {
        user.passwordHash = passwordHash;
      }
    },
    updateProfile: async (
      id: string,
      updates: { fullName?: string; email?: string | null },
    ) => {
      const user = usersStore.get(id);
      if (!user) return null;
      if (updates.fullName !== undefined) user.fullName = updates.fullName;
      if (updates.email !== undefined) user.email = updates.email;
      user.updatedAt = new Date();
      return user;
    },
    updateRole: async (id: string, role: UserRole) => {
      const user = usersStore.get(id);
      if (!user) return null;
      user.role = role;
      return user;
    },
    findPaginated: async (page: number, limit: number) => {
      const all = [...usersStore.values()];
      const start = (page - 1) * limit;
      return { items: all.slice(start, start + limit), total: all.length };
    },
  };

  const inMemoryAuthRepo = {
    createPhoneVerification: async (input: {
      userId: string;
      phoneNumber: string;
      purpose: OtpPurpose;
      codeHash: string;
      expiresAt: Date;
      maxAttempts?: number;
    }) => {
      const record: PhoneVerificationEntity = {
        id: randomUUID(),
        userId: input.userId,
        phoneNumber: input.phoneNumber,
        purpose: input.purpose,
        codeHash: input.codeHash,
        attempts: 0,
        maxAttempts: input.maxAttempts ?? 5,
        expiresAt: input.expiresAt,
        consumedAt: null,
        createdAt: new Date(),
        user: usersStore.get(input.userId)!,
      };
      verificationsStore.push(record);
      return record;
    },
    invalidatePendingVerifications: async (
      userId: string,
      purpose: OtpPurpose,
      consumedAt: Date,
    ) => {
      for (const item of verificationsStore) {
        if (
          item.userId === userId &&
          item.purpose === purpose &&
          item.consumedAt === null
        ) {
          item.consumedAt = consumedAt;
        }
      }
    },
    findLatestActiveVerification: async (
      phoneNumber: string,
      purpose: OtpPurpose,
    ) => {
      const matches = verificationsStore.filter(
        (v) =>
          v.phoneNumber === phoneNumber &&
          v.purpose === purpose &&
          v.consumedAt === null,
      );
      return matches.length > 0 ? matches[matches.length - 1] : null;
    },
    incrementVerificationAttempts: async (id: string) => {
      const item = verificationsStore.find((v) => v.id === id);
      if (item) item.attempts += 1;
    },
    markVerificationConsumed: async (id: string, consumedAt: Date) => {
      const item = verificationsStore.find((v) => v.id === id);
      if (item) item.consumedAt = consumedAt;
    },
    createRefreshToken: async (input: {
      userId: string;
      familyId: string;
      tokenHash: string;
      expiresAt: Date;
      userAgent: string | null;
      ipAddress: string | null;
    }) => {
      const record: RefreshTokenEntity = {
        id: randomUUID(),
        userId: input.userId,
        familyId: input.familyId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
        revokedAt: null,
        replacedByTokenId: null,
        userAgent: input.userAgent,
        ipAddress: input.ipAddress,
        createdAt: new Date(),
        user: usersStore.get(input.userId)!,
      };
      refreshTokensStore.set(record.id, record);
      return record;
    },
    findRefreshTokenByHash: async (tokenHash: string) =>
      [...refreshTokensStore.values()].find((t) => t.tokenHash === tokenHash) ??
      null,
    markRefreshTokenRotated: async (
      id: string,
      revokedAt: Date,
      replacedByTokenId: string,
    ) => {
      const record = refreshTokensStore.get(id);
      if (record) {
        record.revokedAt = revokedAt;
        record.replacedByTokenId = replacedByTokenId;
      }
    },
    revokeRefreshTokenFamily: async (familyId: string, revokedAt: Date) => {
      for (const token of refreshTokensStore.values()) {
        if (token.familyId === familyId && token.revokedAt === null) {
          token.revokedAt = revokedAt;
        }
      }
    },
    revokeAllUserRefreshTokens: async (userId: string, revokedAt: Date) => {
      for (const token of refreshTokensStore.values()) {
        if (token.userId === userId && token.revokedAt === null) {
          token.revokedAt = revokedAt;
        }
      }
    },
  };

  const inMemoryDevicesRepo = {
    findById: async (id: string) => devicesStore.get(id) ?? null,
    findByDeviceCode: async (deviceCode: string) =>
      [...devicesStore.values()].find((d) => d.deviceCode === deviceCode) ??
      null,
    createAndSave: async (input: {
      deviceCode: string;
      ownerUserId: string;
      nickname: string | null;
      brand: string;
      model: string;
      platform: DevicePlatform;
      osVersion: string | null;
      networkGeneration?: string | null;
      appVersion: string | null;
      businessStatus: DeviceBusinessStatus;
      connectivityStatus: DeviceConnectivityStatus;
      enrollmentType: EnrollmentType;
      trackingConsent: boolean;
      trackingConsentAt: Date | null;
    }) => {
      const now = new Date();
      const entity: DeviceEntity = {
        id: randomUUID(),
        deviceCode: input.deviceCode,
        ownerUserId: input.ownerUserId,
        owner: usersStore.get(input.ownerUserId)!,
        nickname: input.nickname,
        brand: input.brand,
        model: input.model,
        platform: input.platform,
        osVersion: input.osVersion,
        networkGeneration: input.networkGeneration ?? null,
        appVersion: input.appVersion,
        businessStatus: input.businessStatus,
        connectivityStatus: input.connectivityStatus,
        enrollmentType: input.enrollmentType,
        trackingConsent: input.trackingConsent,
        trackingConsentAt: input.trackingConsentAt,
        lastSeenAt: null,
        unlinkedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      devicesStore.set(entity.id, entity);
      return entity;
    },
    updateDevice: async (id: string, updates: Partial<DeviceEntity>) => {
      const device = devicesStore.get(id);
      if (!device) return null;
      Object.assign(device, updates, { updatedAt: new Date() });
      return device;
    },
    findPaginated: async (filter: {
      ownerUserId?: string;
      businessStatus?: DeviceBusinessStatus;
      connectivityStatus?: DeviceConnectivityStatus;
      includeUnlinked?: boolean;
      page: number;
      limit: number;
    }) => {
      const filtered = [...devicesStore.values()].filter((device) => {
        if (filter.ownerUserId && device.ownerUserId !== filter.ownerUserId) {
          return false;
        }
        if (filter.businessStatus) {
          if (device.businessStatus !== filter.businessStatus) return false;
        } else if (
          !filter.includeUnlinked &&
          device.businessStatus === DeviceBusinessStatus.UNLINKED
        ) {
          return false;
        }
        if (
          filter.connectivityStatus &&
          device.connectivityStatus !== filter.connectivityStatus
        ) {
          return false;
        }
        return true;
      });
      const start = (filter.page - 1) * filter.limit;
      return {
        items: filtered.slice(start, start + filter.limit),
        total: filtered.length,
      };
    },
    recordEvent: async (input: {
      deviceId: string;
      eventType: string;
      actorUserId?: string | null;
      payload?: Record<string, unknown> | null;
    }) => {
      const event: DeviceEventEntity = {
        id: randomUUID(),
        deviceId: input.deviceId,
        device: devicesStore.get(input.deviceId)!,
        eventType: input.eventType,
        actorUserId: input.actorUserId ?? null,
        payload: input.payload ?? null,
        createdAt: new Date(),
      };
      deviceEventsStore.unshift(event);
      return event;
    },
    findEventsByDeviceId: async (
      deviceId: string,
      page: number,
      limit: number,
    ) => {
      const all = deviceEventsStore.filter((e) => e.deviceId === deviceId);
      const start = (page - 1) * limit;
      return { items: all.slice(start, start + limit), total: all.length };
    },
  };

  const inMemoryDeviceIdentityRepo = {
    findActiveIdentifierByLookupHash: async (lookupHash: string) =>
      deviceIdentifiersStore.find(
        (item) => item.lookupHash === lookupHash && item.isActive,
      ) ?? null,
    findActiveIdentifiersByDeviceId: async (deviceId: string) =>
      deviceIdentifiersStore.filter(
        (item) => item.deviceId === deviceId && item.isActive,
      ),
    saveIdentifier: async (
      deviceId: string,
      payload: ProtectedIdentifierPayload,
    ) => {
      const now = new Date();
      const entity: DeviceIdentifierEntity = {
        id: randomUUID(),
        deviceId,
        device: devicesStore.get(deviceId)!,
        identifierType: payload.identifierType,
        encryptedValue: payload.encryptedValue,
        lookupHash: payload.lookupHash,
        maskedValue: payload.maskedValue,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };
      deviceIdentifiersStore.push(entity);
      return entity;
    },
    deactivateIdentifiersForDevice: async (deviceId: string) => {
      for (const item of deviceIdentifiersStore) {
        if (item.deviceId === deviceId && item.isActive) {
          item.isActive = false;
        }
      }
    },
    deactivateIdentifiersForDeviceByType: async (
      deviceId: string,
      identifierType: DeviceIdentifierType,
    ) => {
      for (const item of deviceIdentifiersStore) {
        if (
          item.deviceId === deviceId &&
          item.identifierType === identifierType &&
          item.isActive
        ) {
          item.isActive = false;
        }
      }
    },
    findKeysByDeviceId: async (deviceId: string) =>
      deviceKeysStore
        .filter((k) => k.deviceId === deviceId)
        .sort((a, b) => b.keyVersion - a.keyVersion),
    findKeyById: async (id: string) =>
      deviceKeysStore.find((k) => k.id === id) ?? null,
    findActiveKeyByDeviceAndVersion: async (
      deviceId: string,
      keyVersion: number,
    ) =>
      deviceKeysStore.find(
        (k) =>
          k.deviceId === deviceId &&
          k.keyVersion === keyVersion &&
          k.status === DeviceKeyStatus.ACTIVE,
      ) ?? null,
    createKey: async (input: {
      deviceId: string;
      keyVersion: number;
      algorithm: DeviceKeyAlgorithm;
      publicKeyPem: string;
      fingerprintSha256: string;
    }) => {
      const entity: DeviceKeyEntity = {
        id: randomUUID(),
        deviceId: input.deviceId,
        device: devicesStore.get(input.deviceId)!,
        keyVersion: input.keyVersion,
        algorithm: input.algorithm,
        publicKeyPem: input.publicKeyPem,
        fingerprintSha256: input.fingerprintSha256,
        status: DeviceKeyStatus.ACTIVE,
        lastVerifiedAt: null,
        revokedAt: null,
        createdAt: new Date(),
      };
      deviceKeysStore.push(entity);
      return entity;
    },
    markActiveKeysRotated: async (deviceId: string) => {
      for (const key of deviceKeysStore) {
        if (key.deviceId === deviceId && key.status === DeviceKeyStatus.ACTIVE) {
          key.status = DeviceKeyStatus.ROTATED;
        }
      }
    },
    revokeKey: async (keyId: string, revokedAt: Date) => {
      const key = deviceKeysStore.find((k) => k.id === keyId);
      if (key) {
        key.status = DeviceKeyStatus.REVOKED;
        key.revokedAt = revokedAt;
      }
    },
    revokeAllDeviceKeys: async (deviceId: string, revokedAt: Date) => {
      for (const key of deviceKeysStore) {
        if (
          key.deviceId === deviceId &&
          key.status !== DeviceKeyStatus.REVOKED
        ) {
          key.status = DeviceKeyStatus.REVOKED;
          key.revokedAt = revokedAt;
        }
      }
    },
    touchKeyLastVerified: async (keyId: string, verifiedAt: Date) => {
      const key = deviceKeysStore.find((k) => k.id === keyId);
      if (key) key.lastVerifiedAt = verifiedAt;
    },
    createChallenge: async (input: {
      deviceId: string;
      nonce: string;
      expiresAt: Date;
    }) => {
      const entity: DeviceChallengeEntity = {
        id: randomUUID(),
        deviceId: input.deviceId,
        device: devicesStore.get(input.deviceId)!,
        nonce: input.nonce,
        expiresAt: input.expiresAt,
        consumedAt: null,
        createdAt: new Date(),
      };
      deviceChallengesStore.push(entity);
      return entity;
    },
    findChallenge: async (deviceId: string, nonce: string) =>
      deviceChallengesStore.find(
        (c) => c.deviceId === deviceId && c.nonce === nonce,
      ) ?? null,
    markChallengeConsumed: async (id: string, consumedAt: Date) => {
      const challenge = deviceChallengesStore.find((c) => c.id === id);
      if (challenge) challenge.consumedAt = consumedAt;
    },
    createEnrollment: async (input: {
      deviceId: string;
      enrollmentType: EnrollmentType;
      status: EnrollmentStatus;
      enterpriseReference?: string | null;
      enrolledAt?: Date | null;
    }) => {
      const now = new Date();
      const entity: DeviceEnrollmentEntity = {
        id: randomUUID(),
        deviceId: input.deviceId,
        device: devicesStore.get(input.deviceId)!,
        enrollmentType: input.enrollmentType,
        status: input.status,
        enterpriseReference: input.enterpriseReference ?? null,
        enrolledAt: input.enrolledAt ?? null,
        createdAt: now,
        updatedAt: now,
      };
      deviceEnrollmentsStore.push(entity);
      return entity;
    },
    findLatestEnrollmentByDeviceId: async (deviceId: string) => {
      const matches = deviceEnrollmentsStore.filter(
        (e) => e.deviceId === deviceId,
      );
      return matches.length > 0 ? matches[matches.length - 1] : null;
    },
  };

  const inMemoryLocationsRepo = {
    findByClientEventId: async (deviceId: string, clientEventId: string) =>
      deviceLocationsStore.find(
        (loc) =>
          loc.deviceId === deviceId && loc.clientEventId === clientEventId,
      ) ?? null,
    createLocation: async (input: CreateLocationInput) => {
      const entity: DeviceLocationEntity = {
        id: randomUUID(),
        deviceId: input.deviceId,
        device: devicesStore.get(input.deviceId)!,
        clientEventId: input.clientEventId,
        latitude: input.latitude,
        longitude: input.longitude,
        accuracyMeters: input.accuracyMeters,
        altitudeMeters: input.altitudeMeters,
        speedMps: input.speedMps,
        headingDegrees: input.headingDegrees,
        batteryLevel: input.batteryLevel,
        connectionType: input.connectionType,
        provider: input.provider,
        notes: input.notes ?? null,
        recordedAt: input.recordedAt,
        receivedAt: new Date(),
      };
      deviceLocationsStore.unshift(entity);
      return entity;
    },
    findLatestByDeviceId: async (deviceId: string) =>
      deviceLocationsStore.find((loc) => loc.deviceId === deviceId) ?? null,
    findById: async (deviceId: string, locationId: string) =>
      deviceLocationsStore.find(
        (loc) => loc.deviceId === deviceId && loc.id === locationId,
      ) ?? null,
    updateLocation: async (
      deviceId: string,
      locationId: string,
      updates: Partial<DeviceLocationEntity>,
    ) => {
      const existing = deviceLocationsStore.find(
        (loc) => loc.deviceId === deviceId && loc.id === locationId,
      );
      if (!existing) return null;
      Object.assign(existing, updates);
      return existing;
    },
    deleteById: async (deviceId: string, locationId: string) => {
      const idx = deviceLocationsStore.findIndex(
        (loc) => loc.deviceId === deviceId && loc.id === locationId,
      );
      if (idx === -1) return false;
      deviceLocationsStore.splice(idx, 1);
      return true;
    },
    deleteAllByDeviceId: async (deviceId: string) => {
      let removed = 0;
      for (let i = deviceLocationsStore.length - 1; i >= 0; i -= 1) {
        if (deviceLocationsStore[i].deviceId === deviceId) {
          deviceLocationsStore.splice(i, 1);
          removed += 1;
        }
      }
      return removed;
    },
    findHistory: async (params: {
      deviceId: string;
      from?: Date;
      to?: Date;
      page: number;
      limit: number;
    }) => {
      const filtered = deviceLocationsStore.filter((loc) => {
        if (loc.deviceId !== params.deviceId) return false;
        if (params.from && loc.recordedAt < params.from) return false;
        if (params.to && loc.recordedAt > params.to) return false;
        return true;
      });
      const start = (params.page - 1) * params.limit;
      return {
        items: filtered.slice(start, start + params.limit),
        total: filtered.length,
      };
    },
    findPermissionStatusByDeviceId: async (deviceId: string) =>
      locationPermissionsStore.get(deviceId) ?? null,
    upsertPermissionStatus: async (input: UpsertLocationStatusInput) => {
      const existing = locationPermissionsStore.get(input.deviceId);
      const updated: LocationPermissionEntity = {
        id: existing?.id ?? randomUUID(),
        deviceId: input.deviceId,
        device: devicesStore.get(input.deviceId)!,
        consentGranted: input.consentGranted,
        foregroundPermissionGranted: input.foregroundPermissionGranted,
        backgroundPermissionGranted: input.backgroundPermissionGranted,
        gpsEnabled: input.gpsEnabled,
        connectionType: input.connectionType,
        trackingProfile:
          input.trackingProfile ??
          existing?.trackingProfile ??
          TrackingProfile.NORMAL,
        lastStatusAt: input.lastStatusAt,
        updatedAt: new Date(),
      };
      locationPermissionsStore.set(input.deviceId, updated);
      return updated;
    },
  };

  const inMemoryRecoveryRepo = {
    createTheftReport: async (input: {
      deviceId: string;
      reporterUserId: string;
      incidentAt: Date;
      description: string;
      lastKnownLocationNote: string | null;
      policeReportReference: string | null;
    }) => {
      const entity: TheftReportEntity = {
        id: randomUUID(),
        deviceId: input.deviceId,
        device: devicesStore.get(input.deviceId)!,
        reporterUserId: input.reporterUserId,
        reporter: usersStore.get(input.reporterUserId)!,
        incidentAt: input.incidentAt,
        description: input.description,
        lastKnownLocationNote: input.lastKnownLocationNote,
        policeReportReference: input.policeReportReference,
        createdAt: new Date(),
      };
      theftReportsStore.set(entity.id, entity);
      return entity;
    },
    findReportById: async (id: string) => theftReportsStore.get(id) ?? null,
    createRecoveryCase: async (input: {
      caseNumber: string;
      deviceId: string;
      ownerUserId: string;
      theftReportId: string;
      notes: string | null;
    }) => {
      const now = new Date();
      const entity: RecoveryCaseEntity = {
        id: randomUUID(),
        caseNumber: input.caseNumber,
        deviceId: input.deviceId,
        device: devicesStore.get(input.deviceId)!,
        ownerUserId: input.ownerUserId,
        owner: usersStore.get(input.ownerUserId)!,
        theftReportId: input.theftReportId,
        theftReport: theftReportsStore.get(input.theftReportId)!,
        status: RecoveryCaseStatus.OPEN,
        assignedOperatorUserId: null,
        notes: input.notes,
        openedAt: now,
        closedAt: null,
        updatedAt: now,
      };
      recoveryCasesStore.set(entity.id, entity);
      return entity;
    },
    findActiveCaseByDeviceId: async (deviceId: string) =>
      [...recoveryCasesStore.values()].find(
        (c) =>
          c.deviceId === deviceId &&
          (c.status === RecoveryCaseStatus.OPEN ||
            c.status === RecoveryCaseStatus.IN_PROGRESS),
      ) ?? null,
    findCaseById: async (id: string) => {
      const c = recoveryCasesStore.get(id);
      if (!c) return null;
      c.device = devicesStore.get(c.deviceId)!;
      c.theftReport = theftReportsStore.get(c.theftReportId)!;
      return c;
    },
    updateRecoveryCase: async (
      id: string,
      updates: Partial<RecoveryCaseEntity>,
    ) => {
      const c = recoveryCasesStore.get(id);
      if (!c) return null;
      Object.assign(c, updates, { updatedAt: new Date() });
      c.device = devicesStore.get(c.deviceId)!;
      return c;
    },
    findPaginatedCases: async (filter: {
      ownerUserId?: string;
      status?: RecoveryCaseStatus;
      page: number;
      limit: number;
    }) => {
      const filtered = [...recoveryCasesStore.values()].filter((c) => {
        if (filter.ownerUserId && c.ownerUserId !== filter.ownerUserId) {
          return false;
        }
        if (filter.status && c.status !== filter.status) return false;
        return true;
      });
      const start = (filter.page - 1) * filter.limit;
      return {
        items: filtered.slice(start, start + filter.limit),
        total: filtered.length,
      };
    },
  };

  const inMemorySubscriptionsRepo = {
    findAllActivePlans: async () => plansStore.filter((p) => p.isActive),
    findPlanByTier: async (tier: SubscriptionPlanTier) =>
      plansStore.find((p) => p.tier === tier && p.isActive) ?? null,
    findPlanById: async (id: string) =>
      plansStore.find((p) => p.id === id) ?? null,
    findActiveSubscriptionByUserId: async (userId: string) =>
      [...subscriptionsStore.values()].find(
        (s) => s.userId === userId && s.status === SubscriptionStatus.ACTIVE,
      ) ?? null,
    findLatestSubscriptionByUserId: async (userId: string) => {
      const matches = [...subscriptionsStore.values()].filter(
        (s) => s.userId === userId,
      );
      return matches.length > 0 ? matches[matches.length - 1] : null;
    },
    findSubscriptionById: async (id: string) =>
      subscriptionsStore.get(id) ?? null,
    cancelActiveSubscriptionsForUser: async (userId: string) => {
      for (const s of subscriptionsStore.values()) {
        if (s.userId === userId && s.status === SubscriptionStatus.ACTIVE) {
          s.status = SubscriptionStatus.CANCELLED;
        }
      }
    },
    createSubscription: async (input: {
      userId: string;
      planId: string;
      billingCycle: BillingCycle;
      status: SubscriptionStatus;
      startsAt: Date | null;
      endsAt: Date | null;
    }) => {
      const now = new Date();
      const plan = plansStore.find((p) => p.id === input.planId)!;
      const entity: SubscriptionEntity = {
        id: randomUUID(),
        userId: input.userId,
        user: usersStore.get(input.userId)!,
        planId: input.planId,
        plan,
        billingCycle: input.billingCycle,
        status: input.status,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        createdAt: now,
        updatedAt: now,
      };
      subscriptionsStore.set(entity.id, entity);
      return entity;
    },
    updateSubscription: async (
      id: string,
      updates: Partial<SubscriptionEntity>,
    ) => {
      const sub = subscriptionsStore.get(id);
      if (!sub) return null;
      Object.assign(sub, updates, { updatedAt: new Date() });
      return sub;
    },
    createPayment: async (input: {
      userId: string;
      subscriptionId: string;
      planId: string;
      provider: PaymentProvider;
      amountMzn: number;
      providerReference: string;
      checkoutMetadata: Record<string, unknown> | null;
    }) => {
      const now = new Date();
      const entity: PaymentEntity = {
        id: randomUUID(),
        userId: input.userId,
        user: usersStore.get(input.userId)!,
        subscriptionId: input.subscriptionId,
        subscription: subscriptionsStore.get(input.subscriptionId)!,
        planId: input.planId,
        plan: plansStore.find((p) => p.id === input.planId)!,
        provider: input.provider,
        amountMzn: input.amountMzn,
        currency: 'MZN',
        status: PaymentStatus.PENDING,
        providerReference: input.providerReference,
        checkoutMetadata: input.checkoutMetadata,
        confirmedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      paymentsStore.set(entity.id, entity);
      return entity;
    },
    findPaymentByProviderReference: async (
      provider: PaymentProvider,
      providerReference: string,
    ) =>
      [...paymentsStore.values()].find(
        (p) =>
          p.provider === provider && p.providerReference === providerReference,
      ) ?? null,
    updatePaymentStatus: async (
      id: string,
      status: PaymentStatus,
      confirmedAt: Date | null,
    ) => {
      const payment = paymentsStore.get(id);
      if (!payment) return null;
      payment.status = status;
      payment.confirmedAt = confirmedAt;
      payment.updatedAt = new Date();
      return payment;
    },
    findPaymentsByUserId: async (
      userId: string,
      page: number,
      limit: number,
    ) => {
      const all = [...paymentsStore.values()].filter(
        (p) => p.userId === userId,
      );
      const start = (page - 1) * limit;
      return { items: all.slice(start, start + limit), total: all.length };
    },
  };

  const inMemoryMonitoringRepo = {
    expireStaleSessions: async (deviceId: string, now: Date) => {
      for (const s of monitoringSessionsStore) {
        if (
          s.deviceId === deviceId &&
          s.status === MonitoringSessionStatus.ACTIVE &&
          s.expiresAt.getTime() <= now.getTime()
        ) {
          s.status = MonitoringSessionStatus.EXPIRED;
          s.endedAt = now;
        }
      }
    },
    createSession: async (input: CreateMonitoringSessionInput) => {
      const entity: MonitoringSessionEntity = {
        id: randomUUID(),
        deviceId: input.deviceId,
        device: devicesStore.get(input.deviceId)!,
        ownerUserId: input.ownerUserId,
        owner: usersStore.get(input.ownerUserId)!,
        sessionType: input.sessionType,
        status: MonitoringSessionStatus.ACTIVE,
        consentConfirmed: input.consentConfirmed,
        consentStatement: input.consentStatement,
        activeIndicator: input.activeIndicator,
        startedAt: new Date(),
        expiresAt: input.expiresAt,
        endedAt: null,
      };
      monitoringSessionsStore.push(entity);
      return entity;
    },
    findSessionById: async (deviceId: string, sessionId: string) =>
      monitoringSessionsStore.find(
        (s) => s.deviceId === deviceId && s.id === sessionId,
      ) ?? null,
    stopSession: async (deviceId: string, sessionId: string, endedAt: Date) => {
      const s = monitoringSessionsStore.find(
        (item) => item.deviceId === deviceId && item.id === sessionId,
      );
      if (!s) return null;
      s.status = MonitoringSessionStatus.STOPPED;
      s.endedAt = endedAt;
      return s;
    },
    listSessionsByDeviceId: async (deviceId: string, limit = 20) =>
      monitoringSessionsStore
        .filter((s) => s.deviceId === deviceId)
        .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
        .slice(0, limit),
    createMediaCapture: async (input: CreateMediaCaptureInput) => {
      const entity: DeviceMediaCaptureEntity = {
        id: randomUUID(),
        deviceId: input.deviceId,
        device: devicesStore.get(input.deviceId)!,
        sessionId: input.sessionId,
        session: null,
        capturedByUserId: input.capturedByUserId,
        capturedByUser: null,
        captureType: input.captureType,
        lens: input.lens,
        mimeType: input.mimeType,
        fileSizeBytes: input.fileSizeBytes,
        durationSeconds: input.durationSeconds,
        checksumSha256: input.checksumSha256,
        dataUrl: input.dataUrl,
        indicatorDisplayed: input.indicatorDisplayed,
        notes: input.notes,
        capturedAt: input.capturedAt,
        createdAt: new Date(),
      };
      mediaCapturesStore.push(entity);
      return entity;
    },
    findMediaCaptureById: async (deviceId: string, captureId: string) =>
      mediaCapturesStore.find(
        (m) => m.deviceId === deviceId && m.id === captureId,
      ) ?? null,
    listMediaCapturesByDeviceId: async (deviceId: string, limit = 30) =>
      mediaCapturesStore
        .filter((m) => m.deviceId === deviceId)
        .sort((a, b) => b.capturedAt.getTime() - a.capturedAt.getTime())
        .slice(0, limit),
    deleteMediaCaptureById: async (deviceId: string, captureId: string) => {
      const idx = mediaCapturesStore.findIndex(
        (m) => m.deviceId === deviceId && m.id === captureId,
      );
      if (idx === -1) return false;
      mediaCapturesStore.splice(idx, 1);
      return true;
    },
    createRemoteCommand: async (input: CreateRemoteCommandInput) => {
      const now = new Date();
      const entity: DeviceRemoteCommandEntity = {
        id: randomUUID(),
        deviceId: input.deviceId,
        device: devicesStore.get(input.deviceId)!,
        issuedByUserId: input.issuedByUserId,
        issuedByUser: usersStore.get(input.issuedByUserId)!,
        commandType: input.commandType,
        status: RemoteCommandStatus.PENDING,
        payload: input.payload,
        acknowledgedAt: null,
        executedAt: null,
        failureReason: null,
        createdAt: now,
        updatedAt: now,
      };
      remoteCommandsStore.push(entity);
      return entity;
    },
    findCommandById: async (deviceId: string, commandId: string) =>
      remoteCommandsStore.find(
        (c) => c.deviceId === deviceId && c.id === commandId,
      ) ?? null,
    listCommandsByDeviceId: async (deviceId: string, limit = 30) =>
      remoteCommandsStore
        .filter((c) => c.deviceId === deviceId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, limit),
    listPendingCommandsForAgent: async (deviceId: string) =>
      remoteCommandsStore.filter(
        (c) =>
          c.deviceId === deviceId &&
          (c.status === RemoteCommandStatus.PENDING ||
            c.status === RemoteCommandStatus.DELIVERED),
      ),
    updateRemoteCommand: async (
      deviceId: string,
      commandId: string,
      updates: Partial<DeviceRemoteCommandEntity>,
    ) => {
      const cmd = remoteCommandsStore.find(
        (c) => c.deviceId === deviceId && c.id === commandId,
      );
      if (!cmd) return null;
      Object.assign(cmd, updates, { updatedAt: new Date() });
      return cmd;
    },
    findSimProfileBySlot: async (deviceId: string, simSlotIndex: number) =>
      simProfilesStore.find(
        (s) => s.deviceId === deviceId && s.simSlotIndex === simSlotIndex,
      ) ?? null,
    listSimProfilesByDeviceId: async (deviceId: string) =>
      simProfilesStore
        .filter((s) => s.deviceId === deviceId)
        .sort((a, b) => a.simSlotIndex - b.simSlotIndex),
    upsertSimProfile: async (input: UpsertSimProfileInput) => {
      const existing = simProfilesStore.find(
        (s) =>
          s.deviceId === input.deviceId &&
          s.simSlotIndex === input.simSlotIndex,
      );
      if (existing) {
        Object.assign(existing, input, { updatedAt: new Date() });
        return existing;
      }
      const entity: DeviceSimProfileEntity = {
        id: randomUUID(),
        device: devicesStore.get(input.deviceId)!,
        ...input,
        updatedAt: new Date(),
      };
      simProfilesStore.push(entity);
      return entity;
    },
    createSecurityAlert: async (input: CreateSecurityAlertInput) => {
      const entity: DeviceSecurityAlertEntity = {
        id: randomUUID(),
        deviceId: input.deviceId,
        device: devicesStore.get(input.deviceId)!,
        ownerUserId: input.ownerUserId,
        owner: usersStore.get(input.ownerUserId)!,
        alertType: input.alertType,
        severity: input.severity,
        status: SecurityAlertStatus.OPEN,
        title: input.title,
        description: input.description,
        metadata: input.metadata,
        acknowledgedAt: null,
        resolvedAt: null,
        createdAt: new Date(),
      };
      securityAlertsStore.push(entity);
      return entity;
    },
    findAlertById: async (deviceId: string, alertId: string) =>
      securityAlertsStore.find(
        (a) => a.deviceId === deviceId && a.id === alertId,
      ) ?? null,
    findRecentOpenAlertByType: async (
      deviceId: string,
      alertType: SecurityAlertType,
      since: Date,
    ) =>
      securityAlertsStore.find(
        (a) =>
          a.deviceId === deviceId &&
          a.alertType === alertType &&
          a.status === SecurityAlertStatus.OPEN &&
          a.createdAt.getTime() > since.getTime(),
      ) ?? null,
    listAlertsByDeviceId: async (deviceId: string, limit = 40) =>
      securityAlertsStore
        .filter((a) => a.deviceId === deviceId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, limit),
    updateAlertStatus: async (
      deviceId: string,
      alertId: string,
      updates: Partial<DeviceSecurityAlertEntity>,
    ) => {
      const alert = securityAlertsStore.find(
        (a) => a.deviceId === deviceId && a.id === alertId,
      );
      if (!alert) return null;
      Object.assign(alert, updates);
      return alert;
    },
  };

  beforeAll(async () => {
    process.env.DB_LAZY_CONNECT = 'true';
    process.env.NODE_ENV = 'test';
    process.env.JWT_ACCESS_SECRET = 'e2e-test-access-secret-key-min-32-chars';
    process.env.JWT_REFRESH_SECRET = 'e2e-test-refresh-secret-key-min-32-chars';
    process.env.DEVICE_IDENTIFIER_ENCRYPTION_KEY =
      'e2e-test-device-identifier-key-32c';
    process.env.PAYMENT_WEBHOOK_SECRET =
      'e2e-test-payment-webhook-hmac-secret-32c';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DataSource)
      .useValue(mockDataSource)
      .overrideProvider(RedisService)
      .useValue(mockRedisService)
      .overrideProvider(UsersRepository)
      .useValue(inMemoryUsersRepo)
      .overrideProvider(AuthRepository)
      .useValue(inMemoryAuthRepo)
      .overrideProvider(DevicesRepository)
      .useValue(inMemoryDevicesRepo)
      .overrideProvider(DeviceIdentityRepository)
      .useValue(inMemoryDeviceIdentityRepo)
      .overrideProvider(LocationsRepository)
      .useValue(inMemoryLocationsRepo)
      .overrideProvider(MonitoringRepository)
      .useValue(inMemoryMonitoringRepo)
      .overrideProvider(RecoveryRepository)
      .useValue(inMemoryRecoveryRepo)
      .overrideProvider(SubscriptionsRepository)
      .useValue(inMemorySubscriptionsRepo)
      .overrideProvider(AuditRepository)
      .useValue({
        createAndSave: async (entry: {
          action: string;
          resourceType: string;
        }) => {
          auditEntries.push(entry);
          return entry;
        },
        findPaginated: async ({ page, limit }: { page: number; limit: number }) => ({
          items: auditEntries.slice((page - 1) * limit, page * limit),
          total: auditEntries.length,
        }),
      })
      .overrideProvider(OTP_DISPATCHER)
      .useValue({
        sendOtp: async (payload: OtpDispatchPayload) => {
          dispatchedOtps.push(payload);
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.listen(0, '127.0.0.1');
    serverUrl = await app.getUrl();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    delete process.env.DB_LAZY_CONNECT;
  });

  it('GET /api/v1/health/live returns 200 ok', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/health/live')
      .expect(200);

    expect(response.body.status).toBe('ok');
    expect(response.headers['x-request-id']).toBeDefined();
  });

  it('GET /api/v1/health returns 200 when dependencies respond ok', async () => {
    mockDataSource.query.mockResolvedValueOnce([{ '?column?': 1 }]);
    mockRedisService.ping.mockResolvedValueOnce({ ok: true, latencyMs: 2 });

    const response = await request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200);

    expect(response.body.status).toBe('ok');
  });

  it('GET /api/v1/health returns 503 when database check fails', async () => {
    mockDataSource.query.mockRejectedValueOnce(new Error('db unreachable'));
    mockRedisService.ping.mockResolvedValueOnce({ ok: true, latencyMs: 1 });

    const response = await request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(503);

    expect(response.body.status).toBe('degraded');
  });

  it('GET /api/docs-json exposes OpenAPI specification', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);

    expect(response.body.info.title).toBe('MobiGuard Core API');
    expect(response.body.paths['/api/v1/auth/register']).toBeDefined();
    expect(response.body.paths['/api/v1/users/me']).toBeDefined();
  });

  it('completes phone registration, OTP verification, RBAC check, refresh rotation, and password reset', async () => {
    // 1. Register by phone without email
    const registerRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Carlos Tembe',
        phoneNumber: '841234567',
        password: 'MobiGuard2026!',
      })
      .expect(201);

    expect(registerRes.body.user.phoneNumber).toBe('+258841234567');
    expect(registerRes.body.user.passwordHash).toBeUndefined();
    expect(registerRes.body.requiresPhoneVerification).toBe(true);

    // 2. Login before verification is blocked
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        phoneNumber: '+258841234567',
        password: 'MobiGuard2026!',
      })
      .expect(403);

    // 3. Verify phone with OTP
    const verificationOtp = dispatchedOtps.find(
      (o) =>
        o.phoneNumber === '+258841234567' &&
        o.purpose === OtpPurpose.PHONE_VERIFICATION,
    );
    expect(verificationOtp).toBeDefined();

    const verifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-phone')
      .send({
        phoneNumber: '+258841234567',
        code: verificationOtp!.code,
      })
      .expect(200);

    const accessToken = verifyRes.body.tokens.accessToken as string;
    const firstRefreshToken = verifyRes.body.tokens.refreshToken as string;
    expect(verifyRes.body.user.status).toBe(UserStatus.ACTIVE);

    // 4. Protected self profile works; unauthenticated request fails
    await request(app.getHttpServer()).get('/api/v1/users/me').expect(401);

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(meRes.body.fullName).toBe('Carlos Tembe');

    // 5. RBAC enforces ADMIN/SUPER_ADMIN on /users listing
    await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(403);

    // 6. Refresh token rotates and reuse revokes family
    const refreshRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: firstRefreshToken })
      .expect(200);
    const secondRefreshToken = refreshRes.body.tokens.refreshToken as string;
    expect(secondRefreshToken).not.toBe(firstRefreshToken);

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: firstRefreshToken })
      .expect(401);

    // Subsequent use of rotated token from revoked family also fails
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: secondRefreshToken })
      .expect(401);

    // 7. Password reset flow
    await request(app.getHttpServer())
      .post('/api/v1/auth/password/reset/request')
      .send({ phoneNumber: '+258841234567' })
      .expect(200);

    const resetOtp = dispatchedOtps.find(
      (o) =>
        o.phoneNumber === '+258841234567' &&
        o.purpose === OtpPurpose.PASSWORD_RESET,
    );
    expect(resetOtp).toBeDefined();

    await request(app.getHttpServer())
      .post('/api/v1/auth/password/reset')
      .send({
        phoneNumber: '+258841234567',
        code: resetOtp!.code,
        newPassword: 'UpdatedPass2026!',
      })
      .expect(200);

    // Old password rejected, new password works
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        phoneNumber: '+258841234567',
        password: 'MobiGuard2026!',
      })
      .expect(401);

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        phoneNumber: '+258841234567',
        password: 'UpdatedPass2026!',
      })
      .expect(200);

    // 8. Logout revokes active session
    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .send({ refreshToken: loginRes.body.tokens.refreshToken })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: loginRes.body.tokens.refreshToken })
      .expect(401);

    expect(auditEntries.some((e) => e.action === 'AUTH_REGISTERED')).toBe(true);
    expect(
      auditEntries.some((e) => e.action === 'AUTH_REFRESH_REUSE_DETECTED'),
    ).toBe(true);
  });

  it('registers devices, isolates ownership, verifies ECDSA identity, rotates keys, and releases identifiers on unlink', async () => {
    const registerUserAndToken = async (
      fullName: string,
      phoneNumber: string,
    ): Promise<string> => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ fullName, phoneNumber, password: 'MobiGuard2026!' })
        .expect(201);

      const otp = [...dispatchedOtps]
        .reverse()
        .find(
          (o) =>
            o.phoneNumber === phoneNumber &&
            o.purpose === OtpPurpose.PHONE_VERIFICATION,
        );

      const verify = await request(app.getHttpServer())
        .post('/api/v1/auth/verify-phone')
        .send({ phoneNumber, code: otp!.code })
        .expect(200);

      return verify.body.tokens.accessToken as string;
    };

    const ownerAToken = await registerUserAndToken('Owner A', '+258842222221');
    const ownerBToken = await registerUserAndToken('Owner B', '+258842222222');

    const keyPair1 = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const pubKey1Pem = keyPair1.publicKey.export({
      type: 'spki',
      format: 'pem',
    }) as string;

    // 1. Register device under Owner A with valid Luhn IMEI and Android Keystore key
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/devices')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({
        brand: 'Samsung',
        model: 'Galaxy A55',
        platform: DevicePlatform.ANDROID,
        osVersion: 'Android 14',
        trackingConsent: true,
        imei: '490154203237518',
        publicKeyPem: pubKey1Pem,
        keyAlgorithm: DeviceKeyAlgorithm.ECDSA_P256,
      })
      .expect(201);

    const deviceId = regRes.body.id as string;
    const deviceCode = regRes.body.deviceCode as string;
    expect(deviceCode.startsWith('MG-')).toBe(true);
    expect(regRes.body.businessStatus).toBe(DeviceBusinessStatus.ACTIVE);
    expect(regRes.body.connectivityStatus).toBe(DeviceConnectivityStatus.OFFLINE);
    expect(regRes.body.networkGeneration).toBe('5G');
    expect(regRes.body.identifiers[0].maskedValue).toBe('***********7518');
    expect(regRes.body.activeKey.keyVersion).toBe(1);

    // 2. Duplicate active IMEI cannot be registered by Owner B
    await request(app.getHttpServer())
      .post('/api/v1/devices')
      .set('Authorization', `Bearer ${ownerBToken}`)
      .send({
        brand: 'Samsung',
        model: 'Galaxy A55',
        trackingConsent: true,
        imei: '490154203237518',
      })
      .expect(409);

    // 3. Cross-owner isolation
    await request(app.getHttpServer())
      .get(`/api/v1/devices/${deviceId}`)
      .set('Authorization', `Bearer ${ownerBToken}`)
      .expect(403);

    const ownerBList = await request(app.getHttpServer())
      .get('/api/v1/devices')
      .set('Authorization', `Bearer ${ownerBToken}`)
      .expect(200);
    expect(ownerBList.body.total).toBe(0);

    // 4. Cryptographic challenge-response authentication
    const challengeRes = await request(app.getHttpServer())
      .post(`/api/v1/device-identity/${deviceId}/challenges`)
      .expect(201);

    const nonce = challengeRes.body.nonce as string;
    const timestamp = new Date().toISOString();
    const canonical = `mobiguard:v1:${deviceCode}:1:${nonce}:${timestamp}`;
    const signature = sign(
      'sha256',
      Buffer.from(canonical, 'utf8'),
      keyPair1.privateKey,
    ).toString('base64');

    const verifyDeviceRes = await request(app.getHttpServer())
      .post(`/api/v1/devices/${deviceId}/verify`)
      .send({ keyVersion: 1, nonce, timestamp, signature })
      .expect(200);

    expect(verifyDeviceRes.body.verified).toBe(true);
    expect(verifyDeviceRes.body.connectivityStatus).toBe(
      DeviceConnectivityStatus.ONLINE,
    );
    expect(verifyDeviceRes.body.deviceAccessToken).toBeDefined();

    // 5. Challenge replay is rejected
    await request(app.getHttpServer())
      .post(`/api/v1/devices/${deviceId}/verify`)
      .send({ keyVersion: 1, nonce, timestamp, signature })
      .expect(401);

    // 6. Key rotation issues keyVersion 2 and invalidates keyVersion 1
    const keyPair2 = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const pubKey2Pem = keyPair2.publicKey.export({
      type: 'spki',
      format: 'pem',
    }) as string;

    const rotatedRes = await request(app.getHttpServer())
      .post(`/api/v1/device-identity/${deviceId}/keys`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({
        algorithm: DeviceKeyAlgorithm.ECDSA_P256,
        publicKeyPem: pubKey2Pem,
      })
      .expect(201);
    expect(rotatedRes.body.keyVersion).toBe(2);

    // 7. Update protection status and inspect device events
    const updatedRes = await request(app.getHttpServer())
      .patch(`/api/v1/devices/${deviceId}`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ protectionEnabled: true, nickname: 'Meu Telemóvel' })
      .expect(200);
    expect(updatedRes.body.businessStatus).toBe(
      DeviceBusinessStatus.PROTECTION_ENABLED,
    );

    const eventsRes = await request(app.getHttpServer())
      .get(`/api/v1/devices/${deviceId}/events`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(200);
    expect(
      eventsRes.body.items.some(
        (e: { eventType: string }) => e.eventType === 'DEVICE_IDENTITY_VERIFIED',
      ),
    ).toBe(true);

    // 8. Unlink frees hardware identifier so Owner B can register the transferred device
    const unlinkRes = await request(app.getHttpServer())
      .delete(`/api/v1/devices/${deviceId}`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .expect(200);
    expect(unlinkRes.body.businessStatus).toBe(DeviceBusinessStatus.UNLINKED);

    const transferRes = await request(app.getHttpServer())
      .post('/api/v1/devices')
      .set('Authorization', `Bearer ${ownerBToken}`)
      .send({
        brand: 'Samsung',
        model: 'Galaxy A55',
        trackingConsent: true,
        imei: '490154203237518',
      })
      .expect(201);
    expect(transferRes.body.ownerUserId).not.toBe(regRes.body.ownerUserId);

    // 9. Register an Apple iOS device (Owner A freed its slot after unlinking) and bind real original serial
    const iosRes = await request(app.getHttpServer())
      .post('/api/v1/devices')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({
        brand: 'Apple',
        model: 'iPhone 15',
        platform: DevicePlatform.IOS,
        osVersion: 'iOS 17',
        trackingConsent: true,
      })
      .expect(201);
    expect(iosRes.body.platform).toBe(DevicePlatform.IOS);
    expect(iosRes.body.networkGeneration).toBe('5G');

    // Reject dummy serial number / all-zero IMEI
    await request(app.getHttpServer())
      .patch(`/api/v1/devices/${iosRes.body.id}`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ serialNumber: '12345678' })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/api/v1/devices/${iosRes.body.id}`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ imei: '000000000000000' })
      .expect(400);

    // Bind real original Apple serial and 15-digit Luhn IMEI cleanly
    const updatedIos = await request(app.getHttpServer())
      .patch(`/api/v1/devices/${iosRes.body.id}`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({
        imei: '864293064821958',
        serialNumber: 'F2LZK981P2Q4',
      })
      .expect(200);
    expect(updatedIos.body.identifiers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          identifierType: 'IMEI',
          maskedValue: '***********1958',
        }),
        expect.objectContaining({
          identifierType: 'SERIAL_NUMBER',
          maskedValue: '********P2Q4',
        }),
      ]),
    );

    // Update serial with slash format (e.g. Xiaomi/Redmi SKU/Serial format)
    const slashSerialRes = await request(app.getHttpServer())
      .patch(`/api/v1/devices/${iosRes.body.id}`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ serialNumber: '48291/K8MP231733' })
      .expect(200);
    expect(slashSerialRes.body.identifiers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          identifierType: 'SERIAL_NUMBER',
          maskedValue: '************1733',
        }),
      ]),
    );
  });

  const setupVerifiedDeviceAccount = async (
    fullName: string,
    phoneNumber: string,
    imei?: string,
  ) => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ fullName, phoneNumber, password: 'MobiGuard2026!' })
      .expect(201);

    const otp = [...dispatchedOtps]
      .reverse()
      .find(
        (o) =>
          o.phoneNumber === phoneNumber &&
          o.purpose === OtpPurpose.PHONE_VERIFICATION,
      );

    const verifyUser = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-phone')
      .send({ phoneNumber, code: otp!.code })
      .expect(200);

    const ownerToken = verifyUser.body.tokens.accessToken as string;
    const keyPair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const publicKeyPem = keyPair.publicKey.export({
      type: 'spki',
      format: 'pem',
    }) as string;

    const deviceRes = await request(app.getHttpServer())
      .post('/api/v1/devices')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        brand: 'Motorola',
        model: 'Moto G35',
        platform: DevicePlatform.ANDROID,
        trackingConsent: true,
        ...(imei ? { imei } : {}),
        publicKeyPem,
        keyAlgorithm: DeviceKeyAlgorithm.ECDSA_P256,
      })
      .expect(201);

    const deviceId = deviceRes.body.id as string;
    const deviceCode = deviceRes.body.deviceCode as string;

    const challenge = await request(app.getHttpServer())
      .post(`/api/v1/device-identity/${deviceId}/challenges`)
      .expect(201);

    const nonce = challenge.body.nonce as string;
    const timestamp = new Date().toISOString();
    const canonical = `mobiguard:v1:${deviceCode}:1:${nonce}:${timestamp}`;
    const signature = sign(
      'sha256',
      Buffer.from(canonical, 'utf8'),
      keyPair.privateKey,
    ).toString('base64');

    const verifyDevice = await request(app.getHttpServer())
      .post(`/api/v1/devices/${deviceId}/verify`)
      .send({ keyVersion: 1, nonce, timestamp, signature })
      .expect(200);

    return {
      ownerToken,
      deviceId,
      deviceCode,
      deviceAccessToken: verifyDevice.body.deviceAccessToken as string,
    };
  };

  it('ingests authenticated GPS coordinates, handles permission status, enforces ownership, and pushes real-time WebSocket updates', async () => {
    const ownerA = await setupVerifiedDeviceAccount('Map Owner', '+258843333331');
    const ownerB = await setupVerifiedDeviceAccount('Other Owner', '+258843333332');

    // Connect authenticated WebSocket client for Owner A
    const wsClient = createSocketClient(`${serverUrl}/ws`, {
      auth: { token: ownerA.deviceAccessToken },
      transports: ['websocket'],
    });
    // Device token must be rejected on user WebSocket namespace
    await new Promise<void>((resolve) => {
      wsClient.on('disconnect', () => resolve());
      wsClient.on('connect_error', () => resolve());
    });
    wsClient.close();

    const ownerSocket = createSocketClient(`${serverUrl}/ws`, {
      auth: { token: ownerA.ownerToken },
      transports: ['websocket'],
    });
    await new Promise<void>((resolve, reject) => {
      ownerSocket.on('connect', () => resolve());
      ownerSocket.on('connect_error', reject);
    });

    const receivedLocationPromise = new Promise<{
      deviceId: string;
      latitude: number;
      longitude: number;
    }>((resolve) => {
      ownerSocket.on('device.location.updated', (payload) => resolve(payload));
    });

    // Subscribe to device room with server-side ownership validation
    const subAck = await ownerSocket.emitWithAck('device:subscribe', {
      deviceId: ownerA.deviceId,
    });
    expect(subAck.subscribed).toBe(true);

    // Owner B cannot subscribe to Owner A's device
    const otherSocket = createSocketClient(`${serverUrl}/ws`, {
      auth: { token: ownerB.ownerToken },
      transports: ['websocket'],
    });
    await new Promise<void>((resolve, reject) => {
      otherSocket.on('connect', () => resolve());
      otherSocket.on('connect_error', reject);
    });
    const forbiddenSub = await otherSocket.emitWithAck('device:subscribe', {
      deviceId: ownerA.deviceId,
    });
    expect(forbiddenSub.subscribed).toBe(false);
    otherSocket.close();

    // 1. Submit coordinates with deviceAccessToken
    const clientEventId = randomUUID();
    const locRes = await request(app.getHttpServer())
      .post('/api/v1/locations')
      .set('Authorization', `Bearer ${ownerA.deviceAccessToken}`)
      .send({
        latitude: -25.9692,
        longitude: 32.5732,
        accuracyMeters: 8.5,
        batteryLevel: 76,
        connectionType: ConnectionType.MOBILE_DATA,
        recordedAt: new Date().toISOString(),
        clientEventId,
      })
      .expect(201);

    expect(locRes.body.latitude).toBe(-25.9692);
    expect(locRes.body.isStale).toBe(false);

    // Real-time WebSocket event delivered to Owner A
    const wsEvent = await receivedLocationPromise;
    expect(wsEvent.deviceId).toBe(ownerA.deviceId);
    expect(wsEvent.latitude).toBe(-25.9692);
    ownerSocket.close();

    // 2. Idempotent retry with same clientEventId does not duplicate history
    await request(app.getHttpServer())
      .post('/api/v1/locations')
      .set('Authorization', `Bearer ${ownerA.deviceAccessToken}`)
      .send({
        latitude: -25.9692,
        longitude: 32.5732,
        accuracyMeters: 8.5,
        connectionType: ConnectionType.MOBILE_DATA,
        recordedAt: new Date().toISOString(),
        clientEventId,
      })
      .expect(201);

    // 3. Report GPS disabled status without inventing coordinates
    await request(app.getHttpServer())
      .post('/api/v1/locations/status')
      .set('Authorization', `Bearer ${ownerA.deviceAccessToken}`)
      .send({
        foregroundPermissionGranted: true,
        backgroundPermissionGranted: false,
        gpsEnabled: false,
        connectionType: ConnectionType.WIFI,
      })
      .expect(200);

    // 4. Query latest, history, and status endpoints with ownership checks
    const latestRes = await request(app.getHttpServer())
      .get(`/api/v1/devices/${ownerA.deviceId}/locations/latest`)
      .set('Authorization', `Bearer ${ownerA.ownerToken}`)
      .expect(200);
    expect(latestRes.body.hasLocation).toBe(true);
    expect(latestRes.body.location.longitude).toBe(32.5732);

    const historyRes = await request(app.getHttpServer())
      .get(`/api/v1/devices/${ownerA.deviceId}/locations/history`)
      .set('Authorization', `Bearer ${ownerA.ownerToken}`)
      .expect(200);
    expect(historyRes.body.total).toBe(1);

    const statusRes = await request(app.getHttpServer())
      .get(`/api/v1/devices/${ownerA.deviceId}/location-status`)
      .set('Authorization', `Bearer ${ownerA.ownerToken}`)
      .expect(200);
    expect(statusRes.body.gpsEnabled).toBe(false);
    expect(statusRes.body.backgroundPermissionGranted).toBe(false);

    // Cross-owner query and check-in blocked
    await request(app.getHttpServer())
      .get(`/api/v1/devices/${ownerA.deviceId}/locations/latest`)
      .set('Authorization', `Bearer ${ownerB.ownerToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/devices/${ownerA.deviceId}/locations/check-in`)
      .set('Authorization', `Bearer ${ownerB.ownerToken}`)
      .send({
        latitude: -25.9689,
        longitude: 32.5741,
        accuracyMeters: 12,
        connectionType: ConnectionType.WIFI,
        recordedAt: new Date().toISOString(),
      })
      .expect(403);

    // 5. Authorized owner GPS check-in (e.g. Web console / Find portal flow)
    const checkInRes = await request(app.getHttpServer())
      .post(`/api/v1/devices/${ownerA.deviceId}/locations/check-in`)
      .set('Authorization', `Bearer ${ownerA.ownerToken}`)
      .send({
        latitude: -25.9689,
        longitude: 32.5741,
        accuracyMeters: 12,
        connectionType: ConnectionType.WIFI,
        recordedAt: new Date().toISOString(),
        clientEventId: randomUUID(),
      })
      .expect(201);
    expect(checkInRes.body.latitude).toBe(-25.9689);
    expect(checkInRes.body.longitude).toBe(32.5741);

    const updatedHistoryRes = await request(app.getHttpServer())
      .get(`/api/v1/devices/${ownerA.deviceId}/locations/history`)
      .set('Authorization', `Bearer ${ownerA.ownerToken}`)
      .expect(200);
    expect(updatedHistoryRes.body.total).toBe(2);

    // 6. Full Location CRUD: read single, calibrate/update, prevent cross-owner edit, delete single, clear
    const pointId = checkInRes.body.id as string;

    await request(app.getHttpServer())
      .get(`/api/v1/devices/${ownerA.deviceId}/locations/${pointId}`)
      .set('Authorization', `Bearer ${ownerA.ownerToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/devices/${ownerA.deviceId}/locations/${pointId}`)
      .set('Authorization', `Bearer ${ownerB.ownerToken}`)
      .send({ latitude: -25.97, notes: 'Cross-owner tamper' })
      .expect(403);

    const calibratedRes = await request(app.getHttpServer())
      .patch(`/api/v1/devices/${ownerA.deviceId}/locations/${pointId}`)
      .set('Authorization', `Bearer ${ownerA.ownerToken}`)
      .send({
        latitude: -25.9685,
        longitude: 32.5749,
        accuracyMeters: 5,
        provider: 'manual-calibration',
        notes: 'Portão principal calibrado no mapa',
      })
      .expect(200);
    expect(calibratedRes.body.latitude).toBe(-25.9685);
    expect(calibratedRes.body.accuracyMeters).toBe(5);
    expect(calibratedRes.body.provider).toBe('manual-calibration');
    expect(calibratedRes.body.notes).toBe('Portão principal calibrado no mapa');

    // 7. Real-time SSE stream enforces ownership and emits initial live snapshot
    await request(app.getHttpServer())
      .get(`/api/v1/devices/${ownerA.deviceId}/locations/stream`)
      .set('Authorization', `Bearer ${ownerB.ownerToken}`)
      .expect(403);

    const sseController = new AbortController();
    const sseRes = await fetch(
      `${serverUrl}/api/v1/devices/${ownerA.deviceId}/locations/stream`,
      {
        headers: { Authorization: `Bearer ${ownerA.ownerToken}` },
        signal: sseController.signal,
      },
    );
    expect(sseRes.status).toBe(200);
    expect(sseRes.headers.get('content-type')).toContain('text/event-stream');
    const reader = sseRes.body?.getReader();
    expect(reader).toBeDefined();
    let ssePayload = '';
    const decoder = new TextDecoder();
    while (reader && !/event:\s*snapshot[\s\S]*\n\n/.test(ssePayload)) {
      const { value, done } = await reader.read();
      if (done) break;
      ssePayload += decoder.decode(value, { stream: true });
    }
    await reader?.cancel().catch(() => undefined);
    sseController.abort();
    expect(ssePayload).toContain('event: snapshot');
    expect(ssePayload).toContain('-25.9685');

    const delSingleRes = await request(app.getHttpServer())
      .delete(`/api/v1/devices/${ownerA.deviceId}/locations/${pointId}`)
      .set('Authorization', `Bearer ${ownerA.ownerToken}`)
      .expect(200);
    expect(delSingleRes.body.deleted).toBe(true);

    const clearRes = await request(app.getHttpServer())
      .delete(`/api/v1/devices/${ownerA.deviceId}/locations`)
      .set('Authorization', `Bearer ${ownerA.ownerToken}`)
      .expect(200);
    expect(clearRes.body.deletedCount).toBe(1);
  });

  it('handles Recovery Center theft reports, chronological reports, Subscriptions/Webhooks, and Audit RBAC', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Recovery User',
        phoneNumber: '+258844444441',
        password: 'MobiGuard2026!',
      })
      .expect(201);

    const otp = [...dispatchedOtps]
      .reverse()
      .find(
        (o) =>
          o.phoneNumber === '+258844444441' &&
          o.purpose === OtpPurpose.PHONE_VERIFICATION,
      );
    const authRes = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-phone')
      .send({ phoneNumber: '+258844444441', code: otp!.code })
      .expect(200);
    const token = authRes.body.tokens.accessToken as string;

    // 1. Audit endpoint blocked for regular OWNER
    await request(app.getHttpServer())
      .get('/api/v1/audit')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);

    // 2. Register device and report theft
    const devRes = await request(app.getHttpServer())
      .post('/api/v1/devices')
      .set('Authorization', `Bearer ${token}`)
      .send({
        brand: 'Xiaomi',
        model: 'Redmi Note 13',
        trackingConsent: true,
      })
      .expect(201);
    const deviceId = devRes.body.id as string;

    const caseRes = await request(app.getHttpServer())
      .post('/api/v1/recovery/reports')
      .set('Authorization', `Bearer ${token}`)
      .send({
        deviceId,
        incidentAt: new Date().toISOString(),
        description: 'Furto ocorrido na paragem do Museu',
        lastKnownLocationNote: 'Museu, Maputo',
      })
      .expect(201);
    const caseId = caseRes.body.id as string;
    expect(caseRes.body.status).toBe(RecoveryCaseStatus.OPEN);
    expect(caseRes.body.deviceBusinessStatus).toBe(DeviceBusinessStatus.STOLEN);

    const reportRes = await request(app.getHttpServer())
      .get(`/api/v1/recovery/cases/${caseId}/report`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(reportRes.body.case.id).toBe(caseId);
    expect(reportRes.body.eventsTimeline.length).toBeGreaterThan(0);

    const closedRes = await request(app.getHttpServer())
      .post(`/api/v1/recovery/cases/${caseId}/close`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        resolution: RecoveryCaseStatus.RECOVERED,
        notes: 'Recuperado junto das autoridades.',
      })
      .expect(200);
    expect(closedRes.body.status).toBe(RecoveryCaseStatus.RECOVERED);
    expect(closedRes.body.deviceBusinessStatus).toBe(
      DeviceBusinessStatus.RECOVERED,
    );

    // 3. Subscriptions & HMAC-verified provider webhook
    const plansRes = await request(app.getHttpServer())
      .get('/api/v1/plans')
      .expect(200);
    expect(plansRes.body.length).toBe(2);

    const checkoutRes = await request(app.getHttpServer())
      .post('/api/v1/payments/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({
        planTier: SubscriptionPlanTier.PREMIUM,
        billingCycle: BillingCycle.MONTHLY,
        provider: PaymentProvider.MPESA,
        payerPhone: '+258844444441',
      })
      .expect(201);
    const providerReference = checkoutRes.body.payment
      .providerReference as string;
    expect(checkoutRes.body.subscription.status).toBe(
      SubscriptionStatus.PENDING_PAYMENT,
    );

    // Forged webhook rejected
    await request(app.getHttpServer())
      .post('/api/v1/payments/webhooks/MPESA')
      .set('x-mobiguard-signature', '0'.repeat(64))
      .send({
        providerReference,
        status: PaymentStatus.CONFIRMED,
        amountMzn: 200,
      })
      .expect(401);

    // Valid HMAC webhook activates subscription
    const verifier = app.get(PaymentWebhookVerifier);
    const validSig = verifier.signPayload(
      PaymentProvider.MPESA,
      providerReference,
      PaymentStatus.CONFIRMED,
      200,
    );

    const webhookRes = await request(app.getHttpServer())
      .post('/api/v1/payments/webhooks/MPESA')
      .set('x-mobiguard-signature', validSig)
      .send({
        providerReference,
        status: PaymentStatus.CONFIRMED,
        amountMzn: 200,
      })
      .expect(200);
    expect(webhookRes.body.subscription.status).toBe(
      SubscriptionStatus.ACTIVE,
    );

    const mySubRes = await request(app.getHttpServer())
      .get('/api/v1/subscriptions/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(mySubRes.body.maxDevices).toBe(3);

    const historyPayRes = await request(app.getHttpServer())
      .get('/api/v1/payments/history')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(historyPayRes.body.total).toBe(1);
  });

  it('handles Advanced Monitoring sessions, authorized camera/audio captures, remote security commands, SIM change detection, and incident reports', async () => {
    const owner = await setupVerifiedDeviceAccount(
      'Monitoring Owner',
      '+258845555551',
      '356938035643809',
    );
    const intruder = await setupVerifiedDeviceAccount(
      'Monitoring Intruder',
      '+258845555552',
      '352099001761481',
    );

    // 1. Cross-owner access blocked
    await request(app.getHttpServer())
      .get(`/api/v1/devices/${owner.deviceId}/monitoring/intelligence`)
      .set('Authorization', `Bearer ${intruder.ownerToken}`)
      .expect(403);

    // 2. Agent capture and remote capture command denied before owner authorizes an active session
    await request(app.getHttpServer())
      .post(`/api/v1/devices/${owner.deviceId}/monitoring/commands`)
      .set('Authorization', `Bearer ${owner.ownerToken}`)
      .send({
        commandType: RemoteCommandType.CAPTURE_PHOTO_FRONT,
      })
      .expect(403);

    const sampleImageBase64 = Buffer.alloc(140_000, 65).toString('base64');
    await request(app.getHttpServer())
      .post('/api/v1/monitoring/agent/captures')
      .set('Authorization', `Bearer ${owner.deviceAccessToken}`)
      .send({
        lens: CameraLens.FRONT,
        mimeType: 'image/jpeg',
        dataUrl: `data:image/jpeg;base64,${sampleImageBase64}`,
        indicatorDisplayed: true,
      })
      .expect(403);

    // 3. Owner starts explicit DUAL monitoring session & dispatches remote phone capture/audio commands
    const sessRes = await request(app.getHttpServer())
      .post(`/api/v1/devices/${owner.deviceId}/monitoring/sessions`)
      .set('Authorization', `Bearer ${owner.ownerToken}`)
      .send({
        sessionType: MonitoringSessionType.DUAL,
        consentConfirmed: true,
        durationMinutes: 15,
      })
      .expect(201);
    expect(sessRes.body.status).toBe(MonitoringSessionStatus.ACTIVE);
    expect(sessRes.body.activeIndicator).toBe('CAMERA_AND_MIC_ACTIVE');
    const sessionId = sessRes.body.id as string;

    const remoteFrontCmd = await request(app.getHttpServer())
      .post(`/api/v1/devices/${owner.deviceId}/monitoring/commands`)
      .set('Authorization', `Bearer ${owner.ownerToken}`)
      .send({
        commandType: RemoteCommandType.CAPTURE_PHOTO_FRONT,
        sessionId,
      })
      .expect(201);
    expect(remoteFrontCmd.body.commandType).toBe(
      RemoteCommandType.CAPTURE_PHOTO_FRONT,
    );

    const remoteAudioCmd = await request(app.getHttpServer())
      .post(`/api/v1/devices/${owner.deviceId}/monitoring/commands`)
      .set('Authorization', `Bearer ${owner.ownerToken}`)
      .send({
        commandType: RemoteCommandType.RECORD_AUDIO,
        sessionId,
        recordDurationSeconds: 10,
      })
      .expect(201);
    expect(remoteAudioCmd.body.payload.recordDurationSeconds).toBe(10);

    // 4. Enrolled agent uploads large (>100KB) front capture and audio clip under active session
    const frontRes = await request(app.getHttpServer())
      .post('/api/v1/monitoring/agent/captures')
      .set('Authorization', `Bearer ${owner.deviceAccessToken}`)
      .send({
        sessionId,
        lens: CameraLens.FRONT,
        mimeType: 'image/jpeg',
        dataUrl: `data:image/jpeg;base64,${sampleImageBase64}`,
        indicatorDisplayed: true,
        notes: 'Captura frontal autorizada',
      })
      .expect(201);
    expect(frontRes.body.captureType).toBe(MediaCaptureType.PHOTO_FRONT);
    expect(frontRes.body.fileSizeBytes).toBe(140_000);

    const sampleAudioBase64 = Buffer.alloc(18_000, 66).toString('base64');
    const audioRes = await request(app.getHttpServer())
      .post('/api/v1/monitoring/agent/audio')
      .set('Authorization', `Bearer ${owner.deviceAccessToken}`)
      .send({
        sessionId,
        mimeType: 'audio/webm',
        durationSeconds: 8,
        dataUrl: `data:audio/webm;base64,${sampleAudioBase64}`,
        indicatorDisplayed: true,
      })
      .expect(201);
    expect(audioRes.body.captureType).toBe(MediaCaptureType.AUDIO_CLIP);
    expect(audioRes.body.durationSeconds).toBe(8);

    // 5. Remote security commands (screen message + wipe confirmation gating)
    const msgCmdRes = await request(app.getHttpServer())
      .post(`/api/v1/devices/${owner.deviceId}/monitoring/commands`)
      .set('Authorization', `Bearer ${owner.ownerToken}`)
      .send({
        commandType: RemoteCommandType.LOCK_SCREEN_MESSAGE,
        lockMessage: 'Telemóvel perdido. Contactar +258845555551.',
        contactPhone: '+258845555551',
      })
      .expect(201);
    expect(msgCmdRes.body.status).toBe(RemoteCommandStatus.PENDING);

    await request(app.getHttpServer())
      .post(`/api/v1/devices/${owner.deviceId}/monitoring/commands`)
      .set('Authorization', `Bearer ${owner.ownerToken}`)
      .send({
        commandType: RemoteCommandType.REMOTE_WIPE,
        confirmationCode: 'INVALID',
      })
      .expect(400);

    const wipeConfirmed = await request(app.getHttpServer())
      .post(`/api/v1/devices/${owner.deviceId}/monitoring/commands`)
      .set('Authorization', `Bearer ${owner.ownerToken}`)
      .send({
        commandType: RemoteCommandType.REMOTE_WIPE,
        confirmationCode: owner.deviceCode,
      })
      .expect(201);
    expect(wipeConfirmed.body.commandType).toBe(RemoteCommandType.REMOTE_WIPE);

    const agentPoll = await request(app.getHttpServer())
      .get('/api/v1/monitoring/agent/commands')
      .set('Authorization', `Bearer ${owner.deviceAccessToken}`)
      .expect(200);
    expect(agentPoll.body.pendingCommands.length).toBeGreaterThanOrEqual(2);
    expect(agentPoll.body.authorizedSessions.length).toBe(1);

    await request(app.getHttpServer())
      .post(`/api/v1/monitoring/agent/commands/${msgCmdRes.body.id}/ack`)
      .set('Authorization', `Bearer ${owner.deviceAccessToken}`)
      .send({ status: RemoteCommandStatus.EXECUTED })
      .expect(200);

    // 6. SIM baseline and swap alert detection
    await request(app.getHttpServer())
      .post('/api/v1/monitoring/agent/sim-telemetry')
      .set('Authorization', `Bearer ${owner.deviceAccessToken}`)
      .send({
        simSlotIndex: 0,
        carrierName: 'Vodacom MZ',
        countryIso: 'MZ',
        iccid: '8925801111222233334',
        simPresent: true,
      })
      .expect(200);

    const swapRes = await request(app.getHttpServer())
      .post('/api/v1/monitoring/agent/sim-telemetry')
      .set('Authorization', `Bearer ${owner.deviceAccessToken}`)
      .send({
        simSlotIndex: 0,
        carrierName: 'Tmcel',
        countryIso: 'MZ',
        iccid: '8925809999888877776',
        simPresent: true,
      })
      .expect(200);
    expect(swapRes.body.simChanged).toBe(true);
    expect(swapRes.body.alert.alertType).toBe(SecurityAlertType.SIM_CHANGED);

    // 7. Full Intelligence dashboard + Incident Report dossier
    const intelRes = await request(app.getHttpServer())
      .get(`/api/v1/devices/${owner.deviceId}/monitoring/intelligence`)
      .set('Authorization', `Bearer ${owner.ownerToken}`)
      .expect(200);
    expect(intelRes.body.visualCaptures.length).toBe(1);
    expect(intelRes.body.audioCaptures.length).toBe(1);
    expect(intelRes.body.simProfiles[0].changeDetectedCount).toBe(1);
    expect(intelRes.body.alerts.length).toBeGreaterThanOrEqual(2);

    const dossierRes = await request(app.getHttpServer())
      .get(`/api/v1/devices/${owner.deviceId}/monitoring/incident-report`)
      .set('Authorization', `Bearer ${owner.ownerToken}`)
      .expect(200);
    expect(dossierRes.body.authorizedMediaSummary.length).toBe(2);
    expect(dossierRes.body.remoteCommands.length).toBe(4);
    expect(dossierRes.body.complianceNotice).toContain('IMEI');

    // Stop active session cleanly
    await request(app.getHttpServer())
      .post(`/api/v1/devices/${owner.deviceId}/monitoring/sessions/${sessionId}/stop`)
      .set('Authorization', `Bearer ${owner.ownerToken}`)
      .expect(200);
  });
});
