import { Injectable } from '@nestjs/common';
import { StructuredLoggerService } from '../../common/logging/structured-logger.service';
import { AuditRepository, CreateAuditLogInput } from './audit.repository';

@Injectable()
export class AuditService {
  constructor(
    private readonly auditRepository: AuditRepository,
    private readonly logger: StructuredLoggerService,
  ) {}

  async record(input: CreateAuditLogInput): Promise<void> {
    try {
      await this.auditRepository.createAndSave(input);
    } catch (err) {
      // Never leak raw errors or lose trace visibility if audit storage fails.
      this.logger.error(
        'Failed to persist audit log entry',
        err instanceof Error ? err.stack : undefined,
        'AuditService',
        { action: input.action, resourceType: input.resourceType },
      );
    }
  }

  listLogs(params: { page: number; limit: number; action?: string }) {
    return this.auditRepository.findPaginated(params);
  }
}
