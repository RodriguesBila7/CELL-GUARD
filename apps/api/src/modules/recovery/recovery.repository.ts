import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { RecoveryCaseStatus } from '@mobiguard/shared-types';
import { RecoveryCaseEntity } from './entities/recovery-case.entity';
import { TheftReportEntity } from './entities/theft-report.entity';

@Injectable()
export class RecoveryRepository {
  constructor(
    @InjectRepository(TheftReportEntity)
    private readonly reportRepo: Repository<TheftReportEntity>,
    @InjectRepository(RecoveryCaseEntity)
    private readonly caseRepo: Repository<RecoveryCaseEntity>,
  ) {}

  async createTheftReport(input: {
    deviceId: string;
    reporterUserId: string;
    incidentAt: Date;
    description: string;
    lastKnownLocationNote: string | null;
    policeReportReference: string | null;
  }): Promise<TheftReportEntity> {
    const entity = this.reportRepo.create(input);
    return this.reportRepo.save(entity);
  }

  findReportById(id: string): Promise<TheftReportEntity | null> {
    return this.reportRepo.findOne({ where: { id } });
  }

  async createRecoveryCase(input: {
    caseNumber: string;
    deviceId: string;
    ownerUserId: string;
    theftReportId: string;
    notes: string | null;
  }): Promise<RecoveryCaseEntity> {
    const entity = this.caseRepo.create({
      ...input,
      status: RecoveryCaseStatus.OPEN,
    });
    return this.caseRepo.save(entity);
  }

  findActiveCaseByDeviceId(
    deviceId: string,
  ): Promise<RecoveryCaseEntity | null> {
    return this.caseRepo.findOne({
      where: {
        deviceId,
        status: In([RecoveryCaseStatus.OPEN, RecoveryCaseStatus.IN_PROGRESS]),
      },
    });
  }

  findCaseById(id: string): Promise<RecoveryCaseEntity | null> {
    return this.caseRepo.findOne({
      where: { id },
      relations: ['theftReport', 'device'],
    });
  }

  async updateRecoveryCase(
    id: string,
    updates: Partial<
      Pick<
        RecoveryCaseEntity,
        'status' | 'notes' | 'assignedOperatorUserId' | 'closedAt'
      >
    >,
  ): Promise<RecoveryCaseEntity | null> {
    await this.caseRepo.update({ id }, updates);
    return this.findCaseById(id);
  }

  async findPaginatedCases(filter: {
    ownerUserId?: string;
    status?: RecoveryCaseStatus;
    page: number;
    limit: number;
  }): Promise<{ items: RecoveryCaseEntity[]; total: number }> {
    const where: Record<string, unknown> = {};
    if (filter.ownerUserId) {
      where.ownerUserId = filter.ownerUserId;
    }
    if (filter.status) {
      where.status = filter.status;
    }

    const [items, total] = await this.caseRepo.findAndCount({
      where,
      relations: ['theftReport', 'device'],
      order: { openedAt: 'DESC' },
      skip: (filter.page - 1) * filter.limit,
      take: filter.limit,
    });
    return { items, total };
  }
}
