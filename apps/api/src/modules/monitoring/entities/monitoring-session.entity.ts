import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import {
  MonitoringSessionStatus,
  MonitoringSessionType,
} from '@mobiguard/shared-types';
import { DeviceEntity } from '../../devices/entities/device.entity';
import { UserEntity } from '../../users/entities/user.entity';

@Entity('monitoring_sessions')
@Index('idx_monitoring_sessions_device_status', ['deviceId', 'status'])
export class MonitoringSessionEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('idx_monitoring_sessions_device_id')
  @Column({ name: 'device_id', type: 'uuid' })
  deviceId!: string;

  @ManyToOne(() => DeviceEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id' })
  device!: DeviceEntity;

  @Column({ name: 'owner_user_id', type: 'uuid' })
  ownerUserId!: string;

  @ManyToOne(() => UserEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'owner_user_id' })
  owner!: UserEntity;

  @Column({
    name: 'session_type',
    type: 'enum',
    enum: MonitoringSessionType,
    enumName: 'monitoring_session_type_enum',
  })
  sessionType!: MonitoringSessionType;

  @Column({
    name: 'status',
    type: 'enum',
    enum: MonitoringSessionStatus,
    enumName: 'monitoring_session_status_enum',
    default: MonitoringSessionStatus.ACTIVE,
  })
  status!: MonitoringSessionStatus;

  @Column({ name: 'consent_confirmed', type: 'boolean', default: false })
  consentConfirmed!: boolean;

  @Column({ name: 'consent_statement', type: 'varchar', length: 255 })
  consentStatement!: string;

  @Column({ name: 'active_indicator', type: 'varchar', length: 40 })
  activeIndicator!: string;

  @CreateDateColumn({ name: 'started_at', type: 'timestamptz' })
  startedAt!: Date;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ name: 'ended_at', type: 'timestamptz', nullable: true })
  endedAt!: Date | null;
}
