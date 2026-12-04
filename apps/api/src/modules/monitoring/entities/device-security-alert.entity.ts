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
  SecurityAlertSeverity,
  SecurityAlertStatus,
  SecurityAlertType,
} from '@mobiguard/shared-types';
import { DeviceEntity } from '../../devices/entities/device.entity';
import { UserEntity } from '../../users/entities/user.entity';

@Entity('device_security_alerts')
@Index('idx_device_security_alerts_device_created', ['deviceId', 'createdAt'])
export class DeviceSecurityAlertEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('idx_device_security_alerts_device_id')
  @Column({ name: 'device_id', type: 'uuid' })
  deviceId!: string;

  @ManyToOne(() => DeviceEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id' })
  device!: DeviceEntity;

  @Index('idx_device_security_alerts_owner_id')
  @Column({ name: 'owner_user_id', type: 'uuid' })
  ownerUserId!: string;

  @ManyToOne(() => UserEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'owner_user_id' })
  owner!: UserEntity;

  @Column({
    name: 'alert_type',
    type: 'enum',
    enum: SecurityAlertType,
    enumName: 'security_alert_type_enum',
  })
  alertType!: SecurityAlertType;

  @Column({
    name: 'severity',
    type: 'enum',
    enum: SecurityAlertSeverity,
    enumName: 'security_alert_severity_enum',
  })
  severity!: SecurityAlertSeverity;

  @Column({
    name: 'status',
    type: 'enum',
    enum: SecurityAlertStatus,
    enumName: 'security_alert_status_enum',
    default: SecurityAlertStatus.OPEN,
  })
  status!: SecurityAlertStatus;

  @Column({ name: 'title', type: 'varchar', length: 140 })
  title!: string;

  @Column({ name: 'description', type: 'text' })
  description!: string;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata!: Record<string, unknown> | null;

  @Column({ name: 'acknowledged_at', type: 'timestamptz', nullable: true })
  acknowledgedAt!: Date | null;

  @Column({ name: 'resolved_at', type: 'timestamptz', nullable: true })
  resolvedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
