import {
  createHash,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserStatus } from '@mobiguard/shared-types';
import { AuditService } from '../audit/audit.service';
import { UserResponseDto } from '../users/dto/user-response.dto';
import { UserEntity } from '../users/entities/user.entity';
import { UsersRepository } from '../users/users.repository';
import { AuthRepository } from './auth.repository';
import {
  ActionMessageResponseDto,
  AuthSessionResponseDto,
  RegisterResponseDto,
} from './dto/auth-response.dto';
import { LoginDto } from './dto/login.dto';
import {
  ConfirmPasswordResetDto,
  RequestPasswordResetDto,
} from './dto/password-reset.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import { ResendOtpDto } from './dto/resend-otp.dto';
import { VerifyPhoneDto } from './dto/verify-phone.dto';
import {
  OtpPurpose,
  PhoneVerificationEntity,
} from './entities/phone-verification.entity';
import { AccessTokenPayload } from './interfaces/authenticated-user.interface';
import { AuthConfigService } from './services/auth-config.service';
import { OTP_DISPATCHER, type OtpDispatcher } from './services/otp-dispatcher.service';
import { PasswordHasherService } from './services/password-hasher.service';
import { normalizePhoneNumber } from './utils/phone.util';

export interface RequestClientMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly authRepository: AuthRepository,
    private readonly passwordHasher: PasswordHasherService,
    private readonly jwtService: JwtService,
    private readonly authConfig: AuthConfigService,
    private readonly auditService: AuditService,
    @Inject(OTP_DISPATCHER) private readonly otpDispatcher: OtpDispatcher,
  ) {}

  async register(
    dto: RegisterDto,
    meta: RequestClientMeta,
  ): Promise<RegisterResponseDto> {
    const phoneNumber = normalizePhoneNumber(dto.phoneNumber);
    const email = dto.email ? dto.email.trim().toLowerCase() : null;

    const existingPhone = await this.usersRepository.findByPhone(phoneNumber);
    if (existingPhone) {
      throw new ConflictException('Phone number is already registered');
    }

    if (email) {
      const existingEmail = await this.usersRepository.findByEmail(email);
      if (existingEmail) {
        throw new ConflictException('Email is already registered');
      }
    }

    const passwordHash = await this.passwordHasher.hash(dto.password);
    const user = await this.usersRepository.createAndSave({
      fullName: dto.fullName.trim(),
      phoneNumber,
      email,
      passwordHash,
    });

    await this.issueOtp(user.id, user.phoneNumber, OtpPurpose.PHONE_VERIFICATION);

    await this.auditService.record({
      actorUserId: user.id,
      action: 'AUTH_REGISTERED',
      resourceType: 'user',
      resourceId: user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { hasEmail: email !== null },
    });

    return {
      user: UserResponseDto.fromEntity(user),
      requiresPhoneVerification: true,
      otpExpiresInSeconds: this.authConfig.otpExpiresInSeconds,
    };
  }

  async verifyPhone(
    dto: VerifyPhoneDto,
    meta: RequestClientMeta,
  ): Promise<AuthSessionResponseDto> {
    const phoneNumber = normalizePhoneNumber(dto.phoneNumber);
    const verification = await this.verifyOtpCode(
      phoneNumber,
      OtpPurpose.PHONE_VERIFICATION,
      dto.code,
    );

    const now = new Date();
    await this.usersRepository.markPhoneVerified(verification.userId, now);

    const user = await this.usersRepository.findById(verification.userId);
    if (!user || user.status === UserStatus.SUSPENDED) {
      throw new ForbiddenException('Account is unavailable');
    }

    await this.auditService.record({
      actorUserId: user.id,
      action: 'AUTH_PHONE_VERIFIED',
      resourceType: 'user',
      resourceId: user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const { session } = await this.issueSession(user, randomUUID(), meta);
    return session;
  }

  async resendOtp(
    dto: ResendOtpDto,
    _meta: RequestClientMeta,
  ): Promise<ActionMessageResponseDto> {
    const phoneNumber = normalizePhoneNumber(dto.phoneNumber);
    const user = await this.usersRepository.findByPhone(phoneNumber);

    const isEligible =
      user &&
      user.status !== UserStatus.SUSPENDED &&
      (dto.purpose === OtpPurpose.PASSWORD_RESET ||
        user.status === UserStatus.PENDING_VERIFICATION);

    if (isEligible) {
      await this.issueOtp(user.id, user.phoneNumber, dto.purpose);
    }

    return {
      message:
        'If the account is eligible, a verification code has been dispatched.',
    };
  }

  async login(
    dto: LoginDto,
    meta: RequestClientMeta,
  ): Promise<AuthSessionResponseDto> {
    const phoneNumber = normalizePhoneNumber(dto.phoneNumber);
    const user = await this.usersRepository.findByPhoneWithPassword(phoneNumber);

    if (!user) {
      await this.auditService.record({
        action: 'AUTH_LOGIN_FAILED',
        resourceType: 'session',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { reason: 'unknown_account' },
      });
      throw new UnauthorizedException('Invalid phone number or password');
    }

    const passwordValid = await this.passwordHasher.verify(
      dto.password,
      user.passwordHash,
    );
    if (!passwordValid) {
      await this.auditService.record({
        actorUserId: user.id,
        action: 'AUTH_LOGIN_FAILED',
        resourceType: 'session',
        resourceId: user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { reason: 'invalid_password' },
      });
      throw new UnauthorizedException('Invalid phone number or password');
    }

    if (user.status === UserStatus.SUSPENDED) {
      throw new ForbiddenException('Account is suspended');
    }

    if (
      user.status === UserStatus.PENDING_VERIFICATION ||
      !user.phoneVerifiedAt
    ) {
      throw new ForbiddenException(
        'Phone verification is required before signing in',
      );
    }

    const now = new Date();
    await this.usersRepository.updateLastLogin(user.id, now);
    user.lastLoginAt = now;

    await this.auditService.record({
      actorUserId: user.id,
      action: 'AUTH_LOGIN_SUCCESS',
      resourceType: 'session',
      resourceId: user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const { session } = await this.issueSession(user, randomUUID(), meta);
    return session;
  }

  async refresh(
    dto: RefreshTokenDto,
    meta: RequestClientMeta,
  ): Promise<AuthSessionResponseDto> {
    const tokenHash = this.hashDigest(dto.refreshToken);
    const storedToken =
      await this.authRepository.findRefreshTokenByHash(tokenHash);

    if (!storedToken) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const now = new Date();
    if (storedToken.revokedAt !== null) {
      // Reuse of an already-rotated token invalidates the entire session family.
      await this.authRepository.revokeRefreshTokenFamily(
        storedToken.familyId,
        now,
      );
      await this.auditService.record({
        actorUserId: storedToken.userId,
        action: 'AUTH_REFRESH_REUSE_DETECTED',
        resourceType: 'session',
        resourceId: storedToken.familyId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      throw new UnauthorizedException(
        'Refresh token reuse detected; session revoked',
      );
    }

    if (storedToken.expiresAt.getTime() <= now.getTime()) {
      throw new UnauthorizedException('Refresh token has expired');
    }

    const user = await this.usersRepository.findById(storedToken.userId);
    if (!user || user.status !== UserStatus.ACTIVE) {
      await this.authRepository.revokeRefreshTokenFamily(
        storedToken.familyId,
        now,
      );
      throw new UnauthorizedException('Account is unavailable');
    }

    const { session, refreshTokenId } = await this.issueSession(
      user,
      storedToken.familyId,
      meta,
    );
    await this.authRepository.markRefreshTokenRotated(
      storedToken.id,
      now,
      refreshTokenId,
    );

    await this.auditService.record({
      actorUserId: user.id,
      action: 'AUTH_TOKEN_REFRESHED',
      resourceType: 'session',
      resourceId: storedToken.familyId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return session;
  }

  async logout(
    dto: RefreshTokenDto,
    meta: RequestClientMeta,
  ): Promise<ActionMessageResponseDto> {
    const tokenHash = this.hashDigest(dto.refreshToken);
    const storedToken =
      await this.authRepository.findRefreshTokenByHash(tokenHash);

    if (storedToken && storedToken.revokedAt === null) {
      await this.authRepository.revokeRefreshTokenFamily(
        storedToken.familyId,
        new Date(),
      );
      await this.auditService.record({
        actorUserId: storedToken.userId,
        action: 'AUTH_LOGOUT',
        resourceType: 'session',
        resourceId: storedToken.familyId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    }

    return { message: 'Session terminated.' };
  }

  async requestPasswordReset(
    dto: RequestPasswordResetDto,
    meta: RequestClientMeta,
  ): Promise<ActionMessageResponseDto> {
    const phoneNumber = normalizePhoneNumber(dto.phoneNumber);
    const user = await this.usersRepository.findByPhone(phoneNumber);

    if (user && user.status !== UserStatus.SUSPENDED) {
      await this.issueOtp(user.id, user.phoneNumber, OtpPurpose.PASSWORD_RESET);
      await this.auditService.record({
        actorUserId: user.id,
        action: 'AUTH_PASSWORD_RESET_REQUESTED',
        resourceType: 'user',
        resourceId: user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    }

    return {
      message:
        'If the account is eligible, a verification code has been dispatched.',
    };
  }

  async confirmPasswordReset(
    dto: ConfirmPasswordResetDto,
    meta: RequestClientMeta,
  ): Promise<ActionMessageResponseDto> {
    const phoneNumber = normalizePhoneNumber(dto.phoneNumber);
    const verification = await this.verifyOtpCode(
      phoneNumber,
      OtpPurpose.PASSWORD_RESET,
      dto.code,
    );

    const user = await this.usersRepository.findById(verification.userId);
    if (!user || user.status === UserStatus.SUSPENDED) {
      throw new ForbiddenException('Account is unavailable');
    }

    const passwordHash = await this.passwordHasher.hash(dto.newPassword);
    await this.usersRepository.updatePasswordHash(user.id, passwordHash);
    await this.authRepository.revokeAllUserRefreshTokens(user.id, new Date());

    await this.auditService.record({
      actorUserId: user.id,
      action: 'AUTH_PASSWORD_RESET_COMPLETED',
      resourceType: 'user',
      resourceId: user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return { message: 'Password updated successfully. Please sign in again.' };
  }

  private async issueOtp(
    userId: string,
    phoneNumber: string,
    purpose: OtpPurpose,
  ): Promise<void> {
    const now = new Date();
    await this.authRepository.invalidatePendingVerifications(
      userId,
      purpose,
      now,
    );

    const code = String(randomInt(100000, 1000000));
    const expiresAt = new Date(
      now.getTime() + this.authConfig.otpExpiresInSeconds * 1000,
    );

    await this.authRepository.createPhoneVerification({
      userId,
      phoneNumber,
      purpose,
      codeHash: this.hashDigest(code),
      expiresAt,
    });

    await this.otpDispatcher.sendOtp({
      phoneNumber,
      code,
      purpose,
      expiresInSeconds: this.authConfig.otpExpiresInSeconds,
    });
  }

  private async verifyOtpCode(
    phoneNumber: string,
    purpose: OtpPurpose,
    code: string,
  ): Promise<PhoneVerificationEntity> {
    const verification = await this.authRepository.findLatestActiveVerification(
      phoneNumber,
      purpose,
    );

    if (!verification) {
      throw new UnauthorizedException('Invalid or expired verification code');
    }

    const now = new Date();
    if (verification.expiresAt.getTime() <= now.getTime()) {
      await this.authRepository.markVerificationConsumed(verification.id, now);
      throw new UnauthorizedException('Invalid or expired verification code');
    }

    if (verification.attempts >= verification.maxAttempts) {
      await this.authRepository.markVerificationConsumed(verification.id, now);
      throw new UnauthorizedException('Maximum verification attempts exceeded');
    }

    const expected = Buffer.from(verification.codeHash, 'hex');
    const candidate = Buffer.from(this.hashDigest(code), 'hex');

    if (
      expected.length !== candidate.length ||
      !timingSafeEqual(expected, candidate)
    ) {
      await this.authRepository.incrementVerificationAttempts(verification.id);
      throw new UnauthorizedException('Invalid or expired verification code');
    }

    await this.authRepository.markVerificationConsumed(verification.id, now);
    return verification;
  }

  private async issueSession(
    user: UserEntity,
    familyId: string,
    meta: RequestClientMeta,
  ): Promise<{ session: AuthSessionResponseDto; refreshTokenId: string }> {
    const rawRefreshToken = randomBytes(48).toString('base64url');
    const refreshExpiresAt = new Date(
      Date.now() + this.authConfig.refreshExpiresInSeconds * 1000,
    );

    const storedRefresh = await this.authRepository.createRefreshToken({
      userId: user.id,
      familyId,
      tokenHash: this.hashDigest(rawRefreshToken),
      expiresAt: refreshExpiresAt,
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
    });

    const payload: AccessTokenPayload = {
      sub: user.id,
      phoneNumber: user.phoneNumber,
      role: user.role,
      status: user.status,
      tokenType: 'access',
    };

    const accessToken = await this.jwtService.signAsync(payload, {
      secret: this.authConfig.accessSecret,
      expiresIn: this.authConfig.accessExpiresInSeconds,
    });

    return {
      refreshTokenId: storedRefresh.id,
      session: {
        user: UserResponseDto.fromEntity(user),
        tokens: {
          accessToken,
          refreshToken: rawRefreshToken,
          tokenType: 'Bearer',
          expiresInSeconds: this.authConfig.accessExpiresInSeconds,
        },
      },
    };
  }

  private hashDigest(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }
}
