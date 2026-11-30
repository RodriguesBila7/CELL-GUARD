import {
  Column,
  Entity,
  Index,
  JoinColumn,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ConnectionType, TrackingProfile } from '@mobiguard/shared-types';
import { DeviceEntity } from '../../devices/entities/device.entity';

@Entity('location_permissions')
export class LocationPermissionEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('uq_location_permissions_device_id', { unique: true })
  @Column({ name: 'device_id', type: 'uuid' })
  deviceId!: string;

  @OneToOne(() => DeviceEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id' })
  device!: DeviceEntity;

  @Column({ name: 'consent_granted', type: 'boolean', default: false })
  consentGranted!: boolean;

  @Column({
    name: 'foreground_permission_granted',
    type: 'boolean',
    default: false,
  })
  foregroundPermissionGranted!: boolean;

  @Column({
    name: 'background_permission_granted',
    type: 'boolean',
    default: false,
  })
  backgroundPermissionGranted!: boolean;

  @Column({ name: 'gps_enabled', type: 'boolean', default: false })
  gpsEnabled!: boolean;

  @Column({
    name: 'connection_type',
    type: 'enum',
    enum: ConnectionType,
    enumName: 'connection_type_enum',
    nullable: true,
  })
  connectionType!: ConnectionType | null;

  @Column({
    name: 'tracking_profile',
    type: 'enum',
    enum: TrackingProfile,
    enumName: 'tracking_profile_enum',
    default: TrackingProfile.NORMAL,
  })
  trackingProfile!: TrackingProfile;

  @Column({ name: 'last_status_at', type: 'timestamptz' })
  lastStatusAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
