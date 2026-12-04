import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  CameraLens,
  MediaCaptureType,
  MonitoringSessionStatus,
  MonitoringSessionType,
  RemoteCommandStatus,
  RemoteCommandType,
  SecurityAlertSeverity,
  SecurityAlertStatus,
  SecurityAlertType,
} from '@mobiguard/shared-types';
import { DeviceMediaCaptureEntity } from '../entities/device-media-capture.entity';
import { DeviceRemoteCommandEntity } from '../entities/device-remote-command.entity';
import { DeviceSecurityAlertEntity } from '../entities/device-security-alert.entity';
import { DeviceSimProfileEntity } from '../entities/device-sim-profile.entity';
import { MonitoringSessionEntity } from '../entities/monitoring-session.entity';

export class StartMonitoringSessionDto {
  @ApiProperty({ enum: MonitoringSessionType })
  @IsEnum(MonitoringSessionType)
  sessionType!: MonitoringSessionType;

  @ApiProperty({ example: true })
  @IsBoolean()
  consentConfirmed!: boolean;

  @ApiPropertyOptional({ minimum: 1, maximum: 60, default: 15 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(60)
  durationMinutes?: number;

  @ApiPropertyOptional({ maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  consentStatement?: string;
}

export class CreateVisualCaptureDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  sessionId?: string;

  @ApiProperty({ enum: CameraLens })
  @IsEnum(CameraLens)
  lens!: CameraLens;

  @ApiProperty({ example: 'image/jpeg' })
  @IsString()
  @Matches(/^image\/(jpeg|png|webp)$/i, {
    message: 'mimeType must be image/jpeg, image/png, or image/webp',
  })
  mimeType!: string;

  @ApiProperty({
    description: 'Base64 encoded Data URL (max ~700KB decoded)',
  })
  @IsString()
  @MaxLength(1_000_000)
  @Matches(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i, {
    message: 'dataUrl must be a valid base64 image data URL',
  })
  dataUrl!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  consentConfirmed?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  indicatorDisplayed?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  capturedAt?: string;

  @ApiPropertyOptional({ maxLength: 280 })
  @IsOptional()
  @IsString()
  @MaxLength(280)
  notes?: string;
}

export class CreateAudioCaptureDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  sessionId?: string;

  @ApiProperty({ example: 'audio/webm' })
  @IsString()
  @Matches(/^audio\/(webm|ogg|mp4|mpeg|wav)(;codecs=[A-Za-z0-9,._-]+)?$/i, {
    message: 'mimeType must be a valid supported audio format',
  })
  mimeType!: string;

  @ApiProperty({ minimum: 1, maximum: 180 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(180)
  durationSeconds!: number;

  @ApiProperty({
    description: 'Base64 encoded Audio Data URL (max ~1.1MB decoded)',
  })
  @IsString()
  @MaxLength(1_600_000)
  @Matches(
    /^data:audio\/(webm|ogg|mp4|mpeg|wav)(;codecs=[A-Za-z0-9,._-]+)?;base64,[A-Za-z0-9+/=]+$/i,
    { message: 'dataUrl must be a valid base64 audio data URL' },
  )
  dataUrl!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  consentConfirmed?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  indicatorDisplayed?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  capturedAt?: string;

  @ApiPropertyOptional({ maxLength: 280 })
  @IsOptional()
  @IsString()
  @MaxLength(280)
  notes?: string;
}

export class IssueRemoteCommandDto {
  @ApiProperty({ enum: RemoteCommandType })
  @IsEnum(RemoteCommandType)
  commandType!: RemoteCommandType;

  @ApiPropertyOptional({ maxLength: 220 })
  @IsOptional()
  @IsString()
  @MaxLength(220)
  lockMessage?: string;

  @ApiPropertyOptional({ maxLength: 32 })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  contactPhone?: string;

  @ApiPropertyOptional({ minimum: 5, maximum: 180, default: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(180)
  alarmDurationSeconds?: number;

  @ApiPropertyOptional({ minimum: 3, maximum: 120, default: 15 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(3)
  @Max(120)
  recordDurationSeconds?: number;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  sessionId?: string;

  @ApiPropertyOptional({
    description: 'Required confirmation (deviceCode) when issuing REMOTE_WIPE',
  })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  confirmationCode?: string;
}

export class AcknowledgeRemoteCommandDto {
  @ApiProperty({
    enum: [
      RemoteCommandStatus.DELIVERED,
      RemoteCommandStatus.EXECUTED,
      RemoteCommandStatus.REJECTED,
    ],
  })
  @IsEnum(RemoteCommandStatus)
  status!:
    | RemoteCommandStatus.DELIVERED
    | RemoteCommandStatus.EXECUTED
    | RemoteCommandStatus.REJECTED;

  @ApiPropertyOptional({ maxLength: 280 })
  @IsOptional()
  @IsString()
  @MaxLength(280)
  failureReason?: string;
}

export class ReportSimTelemetryDto {
  @ApiPropertyOptional({ minimum: 0, maximum: 3, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3)
  simSlotIndex?: number;

  @ApiProperty({ example: 'Vodacom MZ' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  carrierName!: string;

  @ApiPropertyOptional({ example: 'MZ' })
  @IsOptional()
  @IsString()
  @MaxLength(8)
  countryIso?: string;

  @ApiPropertyOptional({
    example: '8925801234567890123',
    description: 'Normalized server-side via SHA-256 and masked; raw ICCID is never stored',
  })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  iccid?: string;

  @ApiProperty({ default: true })
  @IsBoolean()
  simPresent!: boolean;
}

export class UpdateSecurityAlertDto {
  @ApiProperty({
    enum: [SecurityAlertStatus.ACKNOWLEDGED, SecurityAlertStatus.RESOLVED],
  })
  @IsEnum(SecurityAlertStatus)
  status!: SecurityAlertStatus.ACKNOWLEDGED | SecurityAlertStatus.RESOLVED;
}

export class MonitoringSessionDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  deviceId!: string;

  @ApiProperty({ enum: MonitoringSessionType })
  sessionType!: MonitoringSessionType;

  @ApiProperty({ enum: MonitoringSessionStatus })
  status!: MonitoringSessionStatus;

  @ApiProperty()
  consentConfirmed!: boolean;

  @ApiProperty()
  consentStatement!: string;

  @ApiProperty()
  activeIndicator!: string;

  @ApiProperty()
  startedAt!: Date;

  @ApiProperty()
  expiresAt!: Date;

  @ApiProperty({ nullable: true })
  endedAt!: Date | null;

  static fromEntity(entity: MonitoringSessionEntity): MonitoringSessionDto {
    const dto = new MonitoringSessionDto();
    dto.id = entity.id;
    dto.deviceId = entity.deviceId;
    dto.sessionType = entity.sessionType;
    dto.status = entity.status;
    dto.consentConfirmed = entity.consentConfirmed;
    dto.consentStatement = entity.consentStatement;
    dto.activeIndicator = entity.activeIndicator;
    dto.startedAt = entity.startedAt;
    dto.expiresAt = entity.expiresAt;
    dto.endedAt = entity.endedAt;
    return dto;
  }
}

export class MediaCaptureDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  deviceId!: string;

  @ApiProperty({ nullable: true })
  sessionId!: string | null;

  @ApiProperty({ enum: MediaCaptureType })
  captureType!: MediaCaptureType;

  @ApiProperty({ enum: CameraLens, nullable: true })
  lens!: CameraLens | null;

  @ApiProperty()
  mimeType!: string;

  @ApiProperty()
  fileSizeBytes!: number;

  @ApiProperty({ nullable: true })
  durationSeconds!: number | null;

  @ApiProperty()
  checksumSha256!: string;

  @ApiProperty()
  dataUrl!: string;

  @ApiProperty()
  indicatorDisplayed!: boolean;

  @ApiProperty({ nullable: true })
  notes!: string | null;

  @ApiProperty()
  capturedAt!: Date;

  @ApiProperty()
  createdAt!: Date;

  static fromEntity(entity: DeviceMediaCaptureEntity): MediaCaptureDto {
    const dto = new MediaCaptureDto();
    dto.id = entity.id;
    dto.deviceId = entity.deviceId;
    dto.sessionId = entity.sessionId;
    dto.captureType = entity.captureType;
    dto.lens = entity.lens;
    dto.mimeType = entity.mimeType;
    dto.fileSizeBytes = entity.fileSizeBytes;
    dto.durationSeconds = entity.durationSeconds;
    dto.checksumSha256 = entity.checksumSha256;
    dto.dataUrl = entity.dataUrl;
    dto.indicatorDisplayed = entity.indicatorDisplayed;
    dto.notes = entity.notes;
    dto.capturedAt = entity.capturedAt;
    dto.createdAt = entity.createdAt;
    return dto;
  }
}

export class RemoteCommandDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  deviceId!: string;

  @ApiProperty({ enum: RemoteCommandType })
  commandType!: RemoteCommandType;

  @ApiProperty({ enum: RemoteCommandStatus })
  status!: RemoteCommandStatus;

  @ApiProperty({ nullable: true })
  payload!: Record<string, unknown> | null;

  @ApiProperty({ nullable: true })
  acknowledgedAt!: Date | null;

  @ApiProperty({ nullable: true })
  executedAt!: Date | null;

  @ApiProperty({ nullable: true })
  failureReason!: string | null;

  @ApiProperty()
  createdAt!: Date;

  static fromEntity(entity: DeviceRemoteCommandEntity): RemoteCommandDto {
    const dto = new RemoteCommandDto();
    dto.id = entity.id;
    dto.deviceId = entity.deviceId;
    dto.commandType = entity.commandType;
    dto.status = entity.status;
    dto.payload = entity.payload;
    dto.acknowledgedAt = entity.acknowledgedAt;
    dto.executedAt = entity.executedAt;
    dto.failureReason = entity.failureReason;
    dto.createdAt = entity.createdAt;
    return dto;
  }
}

export class SimProfileDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  deviceId!: string;

  @ApiProperty()
  simSlotIndex!: number;

  @ApiProperty()
  carrierName!: string;

  @ApiProperty({ nullable: true })
  countryIso!: string | null;

  @ApiProperty()
  iccidMasked!: string;

  @ApiProperty()
  simState!: string;

  @ApiProperty()
  changeDetectedCount!: number;

  @ApiProperty({ nullable: true })
  lastChangedAt!: Date | null;

  @ApiProperty()
  lastReportedAt!: Date;

  static fromEntity(entity: DeviceSimProfileEntity): SimProfileDto {
    const dto = new SimProfileDto();
    dto.id = entity.id;
    dto.deviceId = entity.deviceId;
    dto.simSlotIndex = entity.simSlotIndex;
    dto.carrierName = entity.carrierName;
    dto.countryIso = entity.countryIso;
    dto.iccidMasked = entity.iccidMasked;
    dto.simState = entity.simState;
    dto.changeDetectedCount = entity.changeDetectedCount;
    dto.lastChangedAt = entity.lastChangedAt;
    dto.lastReportedAt = entity.lastReportedAt;
    return dto;
  }
}

export class SecurityAlertDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  deviceId!: string;

  @ApiProperty({ enum: SecurityAlertType })
  alertType!: SecurityAlertType;

  @ApiProperty({ enum: SecurityAlertSeverity })
  severity!: SecurityAlertSeverity;

  @ApiProperty({ enum: SecurityAlertStatus })
  status!: SecurityAlertStatus;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  description!: string;

  @ApiProperty({ nullable: true })
  metadata!: Record<string, unknown> | null;

  @ApiProperty({ nullable: true })
  acknowledgedAt!: Date | null;

  @ApiProperty({ nullable: true })
  resolvedAt!: Date | null;

  @ApiProperty()
  createdAt!: Date;

  static fromEntity(entity: DeviceSecurityAlertEntity): SecurityAlertDto {
    const dto = new SecurityAlertDto();
    dto.id = entity.id;
    dto.deviceId = entity.deviceId;
    dto.alertType = entity.alertType;
    dto.severity = entity.severity;
    dto.status = entity.status;
    dto.title = entity.title;
    dto.description = entity.description;
    dto.metadata = entity.metadata;
    dto.acknowledgedAt = entity.acknowledgedAt;
    dto.resolvedAt = entity.resolvedAt;
    dto.createdAt = entity.createdAt;
    return dto;
  }
}
