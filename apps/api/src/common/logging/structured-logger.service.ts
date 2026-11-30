import { LoggerService } from '@nestjs/common';

export type LogLevelName = 'error' | 'warn' | 'info' | 'debug' | 'verbose';

const LEVEL_PRIORITY: Record<LogLevelName, number> = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3,
  verbose: 4,
};

/**
 * Structured JSON logger compatible with NestJS LoggerService.
 */
export class StructuredLoggerService implements LoggerService {
  private readonly minPriority: number;

  constructor(logLevel: LogLevelName = 'info') {
    this.minPriority = LEVEL_PRIORITY[logLevel] ?? LEVEL_PRIORITY.info;
  }

  log(message: unknown, context?: string, metadata?: Record<string, unknown>): void {
    this.emit('info', message, context, metadata);
  }

  error(
    message: unknown,
    trace?: string,
    context?: string,
    metadata?: Record<string, unknown>,
  ): void {
    this.emit('error', message, context, {
      ...metadata,
      ...(trace ? { trace } : {}),
    });
  }

  warn(message: unknown, context?: string, metadata?: Record<string, unknown>): void {
    this.emit('warn', message, context, metadata);
  }

  debug(message: unknown, context?: string, metadata?: Record<string, unknown>): void {
    this.emit('debug', message, context, metadata);
  }

  verbose(message: unknown, context?: string, metadata?: Record<string, unknown>): void {
    this.emit('verbose', message, context, metadata);
  }

  formatRecord(
    level: LogLevelName,
    message: unknown,
    context?: string,
    metadata?: Record<string, unknown>,
  ): string {
    const payload = {
      timestamp: new Date().toISOString(),
      level,
      ...(context ? { context } : {}),
      message: typeof message === 'string' ? message : JSON.stringify(message),
      ...(metadata && Object.keys(metadata).length > 0 ? { metadata } : {}),
    };
    return JSON.stringify(payload);
  }

  private emit(
    level: LogLevelName,
    message: unknown,
    context?: string,
    metadata?: Record<string, unknown>,
  ): void {
    if (LEVEL_PRIORITY[level] > this.minPriority) {
      return;
    }

    const line = this.formatRecord(level, message, context, metadata);
    if (level === 'error') {
      process.stderr.write(`${line}\n`);
      return;
    }
    process.stdout.write(`${line}\n`);
  }
}
