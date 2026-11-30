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
import { EnrollmentStatus, EnrollmentType } from '@mobiguard/shared-types';
import { DeviceEntity } from '../../devices/entities/device.entity';

@Entity('device_enrollments')
export class DeviceEnrollmentEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('idx_device_enrollments_device_id')
  @Column({ name: 'device_id', type: 'uuid' })
  deviceId!: string;

  @ManyToOne(() => DeviceEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id' })
  device!: DeviceEntity;

  @Column({
    name: 'enrollment_type',
    type: 'enum',
    enum: EnrollmentType,
    enumName: 'enrollment_type_enum',
  })
  enrollmentType!: EnrollmentType;

  @Column({
    name: 'status',
    type: 'enum',
    enum: EnrollmentStatus,
    enumName: 'enrollment_status_enum',
    default: EnrollmentStatus.ENROLLED,
  })
  status!: EnrollmentStatus;

  @Column({
    name: 'enterprise_reference',
    type: 'varchar',
    length: 160,
    nullable: true,
  })
  enterpriseReference!: string | null;

  @Column({ name: 'enrolled_at', type: 'timestamptz', nullable: true })
  enrolledAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
