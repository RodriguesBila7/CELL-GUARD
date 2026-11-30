import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserRole, UserStatus } from '@mobiguard/shared-types';
import { UserEntity } from './entities/user.entity';

export interface CreateUserInput {
  fullName: string;
  phoneNumber: string;
  email: string | null;
  passwordHash: string;
  role?: UserRole;
  status?: UserStatus;
}

@Injectable()
export class UsersRepository {
  constructor(
    @InjectRepository(UserEntity)
    private readonly repository: Repository<UserEntity>,
  ) {}

  findById(id: string): Promise<UserEntity | null> {
    return this.repository.findOne({ where: { id } });
  }

  findByPhone(phoneNumber: string): Promise<UserEntity | null> {
    return this.repository.findOne({ where: { phoneNumber } });
  }

  findByPhoneWithPassword(phoneNumber: string): Promise<UserEntity | null> {
    return this.repository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.phoneNumber = :phoneNumber', { phoneNumber })
      .getOne();
  }

  findByEmail(email: string): Promise<UserEntity | null> {
    return this.repository.findOne({ where: { email } });
  }

  async createAndSave(input: CreateUserInput): Promise<UserEntity> {
    const entity = this.repository.create({
      fullName: input.fullName,
      phoneNumber: input.phoneNumber,
      email: input.email,
      passwordHash: input.passwordHash,
      role: input.role ?? UserRole.OWNER,
      status: input.status ?? UserStatus.PENDING_VERIFICATION,
    });
    return this.repository.save(entity);
  }

  async markPhoneVerified(id: string, verifiedAt: Date): Promise<void> {
    await this.repository.update(
      { id },
      {
        phoneVerifiedAt: verifiedAt,
        status: UserStatus.ACTIVE,
      },
    );
  }

  async updateLastLogin(id: string, lastLoginAt: Date): Promise<void> {
    await this.repository.update({ id }, { lastLoginAt });
  }

  async updatePasswordHash(id: string, passwordHash: string): Promise<void> {
    await this.repository.update({ id }, { passwordHash });
  }

  async updateProfile(
    id: string,
    updates: { fullName?: string; email?: string | null },
  ): Promise<UserEntity | null> {
    await this.repository.update({ id }, updates);
    return this.findById(id);
  }

  async updateRole(id: string, role: UserRole): Promise<UserEntity | null> {
    await this.repository.update({ id }, { role });
    return this.findById(id);
  }

  async findPaginated(
    page: number,
    limit: number,
  ): Promise<{ items: UserEntity[]; total: number }> {
    const [items, total] = await this.repository.findAndCount({
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { items, total };
  }
}
