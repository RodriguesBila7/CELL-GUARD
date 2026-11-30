import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  DeviceBusinessStatus,
  DeviceConnectivityStatus,
  RecoveryCaseStatus,
} from '@mobiguard/shared-types';
import { RecoveryCaseEntity } from '../entities/recovery-case.entity';
import { TheftReportEntity } from '../entities/theft-report.entity';

export class CreateTheftReportDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  deviceId!: string;

  @ApiProperty({ example: '2026-11-30T16:30:00.000Z' })
  @IsISO8601()
  incidentAt!: string;

  @ApiProperty({ example: 'Subtracted in central Maputo near Av. 24 de Julho.' })
  @IsString()
  @IsNotEmpty()
  @MinLength(5)
  @MaxLength(2000)
  description!: string;

  @ApiPropertyOptional({ example: 'Av. 24 de Julho, Maputo' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  lastKnownLocationNote?: string;

  @ApiPropertyOptional({ example: 'PRM-2026-00412' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  policeReportReference?: string;
}

export class UpdateRecoveryCaseDto {
  @ApiPropertyOptional({ enum: [RecoveryCaseStatus.IN_PROGRESS] })
  @IsOptional()
  @IsEnum(RecoveryCaseStatus)
  status?: RecoveryCaseStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  assignedOperatorUserId?: string;
}

export class CloseRecoveryCaseDto {
  @ApiProperty({
    enum: [RecoveryCaseStatus.RECOVERED, RecoveryCaseStatus.CLOSED_UNRECOVERED],
    default: RecoveryCaseStatus.RECOVERED,
  })
  @IsEnum([
    RecoveryCaseStatus.RECOVERED,
    RecoveryCaseStatus.CLOSED_UNRECOVERED,
  ])
  resolution!:
    | RecoveryCaseStatus.RECOVERED
    | RecoveryCaseStatus.CLOSED_UNRECOVERED;

  @ApiPropertyOptional({ example: 'Device recovered and verified by owner.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class ListRecoveryCasesQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @ApiPropertyOptional({ enum: RecoveryCaseStatus })
  @IsOptional()
  @IsEnum(RecoveryCaseStatus)
  status?: RecoveryCaseStatus;
}

export class TheftReportSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  reporterUserId!: string;

  @ApiProperty()
  incidentAt!: Date;

  @ApiProperty()
  description!: string;

  @ApiPropertyOptional({ nullable: true })
  lastKnownLocationNote!: string | null;

  @ApiPropertyOptional({ nullable: true })
  policeReportReference!: string | null;

  @ApiProperty()
  createdAt!: Date;

  static fromEntity(entity: TheftReportEntity): TheftReportSummaryDto {
    return {
      id: entity.id,
      reporterUserId: entity.reporterUserId,
      incidentAt: entity.incidentAt,
      description: entity.description,
      lastKnownLocationNote: entity.lastKnownLocationNote,
      policeReportReference: entity.policeReportReference,
      createdAt: entity.createdAt,
    };
  }
}

export class RecoveryCaseResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'RC-A1B2C3D4' })
  caseNumber!: string;

  @ApiProperty({ format: 'uuid' })
  deviceId!: string;

  @ApiPropertyOptional({ example: 'MG-A1B2C3D4' })
  deviceCode?: string;

  @ApiProperty({ format: 'uuid' })
  ownerUserId!: string;

  @ApiProperty({ enum: RecoveryCaseStatus })
  status!: RecoveryCaseStatus;

  @ApiPropertyOptional({ enum: DeviceBusinessStatus })
  deviceBusinessStatus?: DeviceBusinessStatus;

  @ApiPropertyOptional({ enum: DeviceConnectivityStatus })
  deviceConnectivityStatus?: DeviceConnectivityStatus;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  assignedOperatorUserId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  notes!: string | null;

  @ApiProperty()
  openedAt!: Date;

  @ApiPropertyOptional({ nullable: true })
  closedAt!: Date | null;

  @ApiPropertyOptional({ type: TheftReportSummaryDto })
  theftReport?: TheftReportSummaryDto;

  static fromEntity(
    entity: RecoveryCaseEntity,
    extras?: {
      deviceCode?: string;
      deviceBusinessStatus?: DeviceBusinessStatus;
      deviceConnectivityStatus?: DeviceConnectivityStatus;
      theftReport?: TheftReportEntity | null;
    },
  ): RecoveryCaseResponseDto {
    return {
      id: entity.id,
      caseNumber: entity.caseNumber,
      deviceId: entity.deviceId,
      deviceCode: extras?.deviceCode ?? entity.device?.deviceCode,
      ownerUserId: entity.ownerUserId,
      status: entity.status,
      deviceBusinessStatus:
        extras?.deviceBusinessStatus ?? entity.device?.businessStatus,
      deviceConnectivityStatus:
        extras?.deviceConnectivityStatus ?? entity.device?.connectivityStatus,
      assignedOperatorUserId: entity.assignedOperatorUserId,
      notes: entity.notes,
      openedAt: entity.openedAt,
      closedAt: entity.closedAt,
      ...(extras?.theftReport || entity.theftReport
        ? {
            theftReport: TheftReportSummaryDto.fromEntity(
              (extras?.theftReport ?? entity.theftReport)!,
            ),
          }
        : {}),
    };
  }
}
