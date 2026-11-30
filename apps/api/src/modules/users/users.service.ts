import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserRole } from '@mobiguard/shared-types';
import { AuditService } from '../audit/audit.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import {
  PaginatedUsersResponseDto,
  UserResponseDto,
} from './dto/user-response.dto';
import { UsersRepository } from './users.repository';

@Injectable()
export class UsersService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly auditService: AuditService,
  ) {}

  async getById(id: string): Promise<UserResponseDto> {
    const user = await this.usersRepository.findById(id);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return UserResponseDto.fromEntity(user);
  }

  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
  ): Promise<UserResponseDto> {
    const existing = await this.usersRepository.findById(userId);
    if (!existing) {
      throw new NotFoundException('User not found');
    }

    const normalizedEmail =
      dto.email === undefined
        ? undefined
        : dto.email === null
          ? null
          : dto.email.trim().toLowerCase();

    if (normalizedEmail && normalizedEmail !== existing.email) {
      const emailOwner = await this.usersRepository.findByEmail(normalizedEmail);
      if (emailOwner && emailOwner.id !== userId) {
        throw new ConflictException('Email is already associated with another account');
      }
    }

    const updated = await this.usersRepository.updateProfile(userId, {
      ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
      ...(normalizedEmail !== undefined ? { email: normalizedEmail } : {}),
    });

    if (!updated) {
      throw new NotFoundException('User not found');
    }

    return UserResponseDto.fromEntity(updated);
  }

  async listUsers(
    page: number,
    limit: number,
  ): Promise<PaginatedUsersResponseDto> {
    const { items, total } = await this.usersRepository.findPaginated(
      page,
      limit,
    );
    return {
      items: items.map(UserResponseDto.fromEntity),
      total,
      page,
      limit,
    };
  }

  async updateRole(
    actorUserId: string,
    targetUserId: string,
    newRole: UserRole,
  ): Promise<UserResponseDto> {
    const target = await this.usersRepository.findById(targetUserId);
    if (!target) {
      throw new NotFoundException('User not found');
    }

    const previousRole = target.role;
    const updated = await this.usersRepository.updateRole(targetUserId, newRole);
    if (!updated) {
      throw new NotFoundException('User not found');
    }

    await this.auditService.record({
      actorUserId,
      action: 'USER_ROLE_UPDATED',
      resourceType: 'user',
      resourceId: targetUserId,
      metadata: { previousRole, newRole },
    });

    return UserResponseDto.fromEntity(updated);
  }
}
