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
import {
  DeviceBusinessStatus,
  DeviceConnectivityStatus,
  DevicePlatform,
  EnrollmentType,
} from '@mobiguard/shared-types';
import { UserEntity } from '../../users/entities/user.entity';

@Entity('devices')
export class DeviceEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('uq_devices_device_code', { unique: true })
  @Column({ name: 'device_code', type: 'varchar', length: 24 })
  deviceCode!: string;

  @Index('idx_devices_owner_user_id')
  @Column({ name: 'owner_user_id', type: 'uuid' })
  ownerUserId!: string;

  @ManyToOne(() => UserEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'owner_user_id' })
  owner!: UserEntity;

  @Column({ name: 'nickname', type: 'varchar', length: 80, nullable: true })
  nickname!: string | null;

  @Column({ name: 'brand', type: 'varchar', length: 60 })
  brand!: string;

  @Column({ name: 'model', type: 'varchar', length: 80 })
  model!: string;

  @Column({
    name: 'platform',
    type: 'enum',
    enum: DevicePlatform,
    enumName: 'device_platform_enum',
    default: DevicePlatform.ANDROID,
  })
  platform!: DevicePlatform;

  @Column({ name: 'os_version', type: 'varchar', length: 40, nullable: true })
  osVersion!: string | null;

  @Column({
    name: 'network_generation',
    type: 'varchar',
    length: 16,
    nullable: true,
  })
  networkGeneration!: string | null;

  @Column({ name: 'app_version', type: 'varchar', length: 40, nullable: true })
  appVersion!: string | null;

  @Column({
    name: 'business_status',
    type: 'enum',
    enum: DeviceBusinessStatus,
    enumName: 'device_business_status_enum',
    default: DeviceBusinessStatus.PENDING,
  })
  businessStatus!: DeviceBusinessStatus;

  @Column({
    name: 'connectivity_status',
    type: 'enum',
    enum: DeviceConnectivityStatus,
    enumName: 'device_connectivity_status_enum',
    default: DeviceConnectivityStatus.OFFLINE,
  })
  connectivityStatus!: DeviceConnectivityStatus;

  @Column({
    name: 'enrollment_type',
    type: 'enum',
    enum: EnrollmentType,
    enumName: 'enrollment_type_enum',
    default: EnrollmentType.CONSUMER,
  })
  enrollmentType!: EnrollmentType;

  @Column({ name: 'tracking_consent', type: 'boolean', default: false })
  trackingConsent!: boolean;

  @Column({ name: 'tracking_consent_at', type: 'timestamptz', nullable: true })
  trackingConsentAt!: Date | null;

  @Column({ name: 'last_seen_at', type: 'timestamptz', nullable: true })
  lastSeenAt!: Date | null;

  @Column({ name: 'unlinked_at', type: 'timestamptz', nullable: true })
  unlinkedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
