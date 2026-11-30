import {
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserRole, UserStatus } from '@mobiguard/shared-types';
import { AuditService } from '../../audit/audit.service';
import { UserEntity } from '../../users/entities/user.entity';
import { UsersRepository } from '../../users/users.repository';
import { AuthRepository } from '../auth.repository';
import { AuthService } from '../auth.service';
import { OtpPurpose } from '../entities/phone-verification.entity';
import { RefreshTokenEntity } from '../entities/refresh-token.entity';
import { AuthConfigService } from '../services/auth-config.service';
import { OtpDispatcher } from '../services/otp-dispatcher.service';
import { PasswordHasherService } from '../services/password-hasher.service';

describe('AuthService', () => {
  let usersRepository: jest.Mocked<UsersRepository>;
  let authRepository: jest.Mocked<AuthRepository>;
  let auditService: jest.Mocked<AuditService>;
  let otpDispatcher: jest.Mocked<OtpDispatcher>;
  let passwordHasher: PasswordHasherService;
  let jwtService: JwtService;
  let authService: AuthService;

  const meta = { ipAddress: '127.0.0.1', userAgent: 'jest' };

  beforeEach(() => {
    usersRepository = {
      findById: jest.fn(),
      findByPhone: jest.fn(),
      findByPhoneWithPassword: jest.fn(),
      findByEmail: jest.fn(),
      createAndSave: jest.fn(),
      markPhoneVerified: jest.fn(),
      updateLastLogin: jest.fn(),
      updatePasswordHash: jest.fn(),
      updateProfile: jest.fn(),
      updateRole: jest.fn(),
      findPaginated: jest.fn(),
    } as unknown as jest.Mocked<UsersRepository>;

    authRepository = {
      createPhoneVerification: jest.fn(),
      invalidatePendingVerifications: jest.fn(),
      findLatestActiveVerification: jest.fn(),
      incrementVerificationAttempts: jest.fn(),
      markVerificationConsumed: jest.fn(),
      createRefreshToken: jest.fn(),
      findRefreshTokenByHash: jest.fn(),
      markRefreshTokenRotated: jest.fn(),
      revokeRefreshTokenFamily: jest.fn(),
      revokeAllUserRefreshTokens: jest.fn(),
    } as unknown as jest.Mocked<AuthRepository>;

    auditService = {
      record: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<AuditService>;

    otpDispatcher = {
      sendOtp: jest.fn().mockResolvedValue(undefined),
    };

    passwordHasher = new PasswordHasherService();
    jwtService = new JwtService();
    const configService = {
      get: jest.fn((key: string, fallback: unknown) => {
        if (key === 'NODE_ENV') return 'test';
        if (key === 'JWT_ACCESS_SECRET') return 'test-access-secret-value-at-least-32-chars';
        if (key === 'JWT_REFRESH_SECRET') return 'test-refresh-secret-value-at-least-32-chars';
        return fallback;
      }),
    } as unknown as ConfigService;

    const authConfig = new AuthConfigService(configService);
    authService = new AuthService(
      usersRepository,
      authRepository,
      passwordHasher,
      jwtService,
      authConfig,
      auditService,
      otpDispatcher,
    );
  });

  it('registers user with normalized phone, optional email, and dispatches OTP', async () => {
    usersRepository.findByPhone.mockResolvedValue(null);
    const createdUser: UserEntity = {
      id: 'user-1',
      fullName: 'Ana Mondlane',
      phoneNumber: '+258841234567',
      email: null,
      passwordHash: 'hashed',
      role: UserRole.OWNER,
      status: UserStatus.PENDING_VERIFICATION,
      phoneVerifiedAt: null,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    usersRepository.createAndSave.mockResolvedValue(createdUser);

    const result = await authService.register(
      {
        fullName: 'Ana Mondlane',
        phoneNumber: '841234567',
        password: 'MobiGuard2026!',
      },
      meta,
    );

    expect(result.user.phoneNumber).toBe('+258841234567');
    expect(result.requiresPhoneVerification).toBe(true);
    expect(otpDispatcher.sendOtp).toHaveBeenCalledWith(
      expect.objectContaining({
        phoneNumber: '+258841234567',
        purpose: OtpPurpose.PHONE_VERIFICATION,
      }),
    );
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'AUTH_REGISTERED' }),
    );
  });

  it('throws ConflictException when registering duplicate phone', async () => {
    usersRepository.findByPhone.mockResolvedValue({
      id: 'existing',
    } as UserEntity);

    await expect(
      authService.register(
        {
          fullName: 'Ana Mondlane',
          phoneNumber: '+258841234567',
          password: 'MobiGuard2026!',
        },
        meta,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('blocks login when phone is not verified', async () => {
    const passwordHash = await passwordHasher.hash('MobiGuard2026!');
    usersRepository.findByPhoneWithPassword.mockResolvedValue({
      id: 'user-1',
      phoneNumber: '+258841234567',
      passwordHash,
      role: UserRole.OWNER,
      status: UserStatus.PENDING_VERIFICATION,
      phoneVerifiedAt: null,
    } as UserEntity);

    await expect(
      authService.login(
        { phoneNumber: '+258841234567', password: 'MobiGuard2026!' },
        meta,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('revokes entire token family when a rotated refresh token is reused', async () => {
    authRepository.findRefreshTokenByHash.mockResolvedValue({
      id: 'token-old',
      userId: 'user-1',
      familyId: 'family-1',
      tokenHash: 'hash',
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: new Date(Date.now() - 1_000),
      replacedByTokenId: 'token-new',
    } as RefreshTokenEntity);

    await expect(
      authService.refresh({ refreshToken: 'a'.repeat(32) }, meta),
    ).rejects.toThrow(UnauthorizedException);

    expect(authRepository.revokeRefreshTokenFamily).toHaveBeenCalledWith(
      'family-1',
      expect.any(Date),
    );
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'AUTH_REFRESH_REUSE_DETECTED' }),
    );
  });
});
