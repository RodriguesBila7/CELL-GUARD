import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type {
  DependencyStatus,
  HealthCheckResponse,
  ServiceDependencyHealth,
} from '@mobiguard/api-contracts';

export class ServiceDependencyHealthDto implements ServiceDependencyHealth {
  @ApiProperty({ enum: ['up', 'down', 'not_configured'], example: 'up' })
  status!: DependencyStatus;

  @ApiPropertyOptional({ example: 4 })
  latencyMs?: number;

  @ApiPropertyOptional({ example: 'Connection refused' })
  message?: string;
}

export class HealthDependenciesDto {
  @ApiProperty({ type: ServiceDependencyHealthDto })
  database!: ServiceDependencyHealthDto;

  @ApiProperty({ type: ServiceDependencyHealthDto })
  redis!: ServiceDependencyHealthDto;
}

export class HealthResponseDto implements HealthCheckResponse {
  @ApiProperty({ enum: ['ok', 'degraded'], example: 'ok' })
  status!: 'ok' | 'degraded';

  @ApiProperty({ example: 'MobiGuard API' })
  service!: string;

  @ApiProperty({ example: '1.0.0' })
  version!: string;

  @ApiProperty({ example: 'development' })
  environment!: string;

  @ApiProperty({ example: '2026-11-28T20:00:00.000Z' })
  timestamp!: string;

  @ApiProperty({ example: 12.4 })
  uptimeSeconds!: number;

  @ApiProperty({ type: HealthDependenciesDto })
  dependencies!: HealthDependenciesDto;
}
