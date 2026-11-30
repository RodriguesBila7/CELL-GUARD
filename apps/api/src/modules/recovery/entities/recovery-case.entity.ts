import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { RecoveryCaseStatus } from '@mobiguard/shared-types';
import { DeviceEntity } from '../../devices/entities/device.entity';
import { UserEntity } from '../../users/entities/user.entity';
import { TheftReportEntity } from './theft-report.entity';

@Entity('recovery_cases')
export class RecoveryCaseEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('uq_recovery_cases_case_number', { unique: true })
  @Column({ name: 'case_number', type: 'varchar', length: 24 })
  caseNumber!: string;

  @Index('idx_recovery_cases_device_id')
  @Column({ name: 'device_id', type: 'uuid' })
  deviceId!: string;

  @ManyToOne(() => DeviceEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id' })
  device!: DeviceEntity;

  @Index('idx_recovery_cases_owner_user_id')
  @Column({ name: 'owner_user_id', type: 'uuid' })
  ownerUserId!: string;

  @ManyToOne(() => UserEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'owner_user_id' })
  owner!: UserEntity;

  @Column({ name: 'theft_report_id', type: 'uuid' })
  theftReportId!: string;

  @ManyToOne(() => TheftReportEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'theft_report_id' })
  theftReport!: TheftReportEntity;

  @Column({
    name: 'status',
    type: 'enum',
    enum: RecoveryCaseStatus,
    enumName: 'recovery_case_status_enum',
    default: RecoveryCaseStatus.OPEN,
  })
  status!: RecoveryCaseStatus;

  @Column({ name: 'assigned_operator_user_id', type: 'uuid', nullable: true })
  assignedOperatorUserId!: string | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes!: string | null;

  @CreateDateColumn({ name: 'opened_at', type: 'timestamptz' })
  openedAt!: Date;

  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt!: Date | null;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
