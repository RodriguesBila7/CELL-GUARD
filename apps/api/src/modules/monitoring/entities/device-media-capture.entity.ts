import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { CameraLens, MediaCaptureType } from '@mobiguard/shared-types';
import { DeviceEntity } from '../../devices/entities/device.entity';
import { UserEntity } from '../../users/entities/user.entity';
import { MonitoringSessionEntity } from './monitoring-session.entity';

@Entity('device_media_captures')
@Index('idx_device_media_captures_device_captured', ['deviceId', 'capturedAt'])
export class DeviceMediaCaptureEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('idx_device_media_captures_device_id')
  @Column({ name: 'device_id', type: 'uuid' })
  deviceId!: string;

  @ManyToOne(() => DeviceEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id' })
  device!: DeviceEntity;

  @Column({ name: 'session_id', type: 'uuid', nullable: true })
  sessionId!: string | null;

  @ManyToOne(() => MonitoringSessionEntity, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'session_id' })
  session!: MonitoringSessionEntity | null;

  @Column({ name: 'captured_by_user_id', type: 'uuid', nullable: true })
  capturedByUserId!: string | null;

  @ManyToOne(() => UserEntity, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'captured_by_user_id' })
  capturedByUser!: UserEntity | null;

  @Column({
    name: 'capture_type',
    type: 'enum',
    enum: MediaCaptureType,
    enumName: 'media_capture_type_enum',
  })
  captureType!: MediaCaptureType;

  @Column({
    name: 'lens',
    type: 'enum',
    enum: CameraLens,
    enumName: 'camera_lens_enum',
    nullable: true,
  })
  lens!: CameraLens | null;

  @Column({ name: 'mime_type', type: 'varchar', length: 64 })
  mimeType!: string;

  @Column({ name: 'file_size_bytes', type: 'integer' })
  fileSizeBytes!: number;

  @Column({ name: 'duration_seconds', type: 'integer', nullable: true })
  durationSeconds!: number | null;

  @Column({ name: 'checksum_sha256', type: 'varchar', length: 64 })
  checksumSha256!: string;

  @Column({ name: 'data_url', type: 'text' })
  dataUrl!: string;

  @Column({ name: 'indicator_displayed', type: 'boolean', default: true })
  indicatorDisplayed!: boolean;

  @Column({ name: 'notes', type: 'varchar', length: 280, nullable: true })
  notes!: string | null;

  @Column({ name: 'captured_at', type: 'timestamptz' })
  capturedAt!: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
