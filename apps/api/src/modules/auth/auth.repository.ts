import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import {
  OtpPurpose,
  PhoneVerificationEntity,
} from './entities/phone-verification.entity';
import { RefreshTokenEntity } from './entities/refresh-token.entity';

export interface CreatePhoneVerificationInput {
  userId: string;
  phoneNumber: string;
  purpose: OtpPurpose;
  codeHash: string;
  expiresAt: Date;
  maxAttempts?: number;
}

export interface CreateRefreshTokenInput {
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  userAgent: string | null;
  ipAddress: string | null;
}

@Injectable()
export class AuthRepository {
  constructor(
    @InjectRepository(RefreshTokenEntity)
    private readonly refreshTokenRepo: Repository<RefreshTokenEntity>,
    @InjectRepository(PhoneVerificationEntity)
    private readonly verificationRepo: Repository<PhoneVerificationEntity>,
  ) {}

  async createPhoneVerification(
    input: CreatePhoneVerificationInput,
  ): Promise<PhoneVerificationEntity> {
    const entity = this.verificationRepo.create({
      userId: input.userId,
      phoneNumber: input.phoneNumber,
      purpose: input.purpose,
      codeHash: input.codeHash,
      expiresAt: input.expiresAt,
      maxAttempts: input.maxAttempts ?? 5,
    });
    return this.verificationRepo.save(entity);
  }

  async invalidatePendingVerifications(
    userId: string,
    purpose: OtpPurpose,
    consumedAt: Date,
  ): Promise<void> {
    await this.verificationRepo.update(
      { userId, purpose, consumedAt: IsNull() },
      { consumedAt },
    );
  }

  findLatestActiveVerification(
    phoneNumber: string,
    purpose: OtpPurpose,
  ): Promise<PhoneVerificationEntity | null> {
    return this.verificationRepo.findOne({
      where: {
        phoneNumber,
        purpose,
        consumedAt: IsNull(),
      },
      order: { createdAt: 'DESC' },
    });
  }

  async incrementVerificationAttempts(id: string): Promise<void> {
    await this.verificationRepo.increment({ id }, 'attempts', 1);
  }

  async markVerificationConsumed(id: string, consumedAt: Date): Promise<void> {
    await this.verificationRepo.update({ id }, { consumedAt });
  }

  async createRefreshToken(
    input: CreateRefreshTokenInput,
  ): Promise<RefreshTokenEntity> {
    const entity = this.refreshTokenRepo.create({
      userId: input.userId,
      familyId: input.familyId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      userAgent: input.userAgent,
      ipAddress: input.ipAddress,
    });
    return this.refreshTokenRepo.save(entity);
  }

  findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenEntity | null> {
    return this.refreshTokenRepo.findOne({ where: { tokenHash } });
  }

  async markRefreshTokenRotated(
    id: string,
    revokedAt: Date,
    replacedByTokenId: string,
  ): Promise<void> {
    await this.refreshTokenRepo.update(
      { id },
      { revokedAt, replacedByTokenId },
    );
  }

  async revokeRefreshTokenFamily(
    familyId: string,
    revokedAt: Date,
  ): Promise<void> {
    await this.refreshTokenRepo.update(
      { familyId, revokedAt: IsNull() },
      { revokedAt },
    );
  }

  async revokeAllUserRefreshTokens(
    userId: string,
    revokedAt: Date,
  ): Promise<void> {
    await this.refreshTokenRepo.update(
      { userId, revokedAt: IsNull() },
      { revokedAt },
    );
  }
}
