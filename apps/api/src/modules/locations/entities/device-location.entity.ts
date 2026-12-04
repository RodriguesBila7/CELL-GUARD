import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ConnectionType } from '@mobiguard/shared-types';
import { DeviceEntity } from '../../devices/entities/device.entity';

@Entity('device_locations')
@Index('idx_device_locations_device_recorded', ['deviceId', 'recordedAt'])
@Index('uq_device_locations_client_event', ['deviceId', 'clientEventId'], {
  unique: true,
  where: '"client_event_id" IS NOT NULL',
})
export class DeviceLocationEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('idx_device_locations_device_id')
  @Column({ name: 'device_id', type: 'uuid' })
  deviceId!: string;

  @ManyToOne(() => DeviceEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id' })
  device!: DeviceEntity;

  @Column({ name: 'client_event_id', type: 'varchar', length: 64, nullable: true })
  clientEventId!: string | null;

  @Column({ name: 'latitude', type: 'double precision' })
  latitude!: number;

  @Column({ name: 'longitude', type: 'double precision' })
  longitude!: number;

  @Column({ name: 'accuracy_meters', type: 'double precision' })
  accuracyMeters!: number;

  @Column({ name: 'altitude_meters', type: 'double precision', nullable: true })
  altitudeMeters!: number | null;

  @Column({ name: 'speed_mps', type: 'double precision', nullable: true })
  speedMps!: number | null;

  @Column({ name: 'heading_degrees', type: 'double precision', nullable: true })
  headingDegrees!: number | null;

  @Column({ name: 'battery_level', type: 'integer', nullable: true })
  batteryLevel!: number | null;

  @Column({
    name: 'connection_type',
    type: 'enum',
    enum: ConnectionType,
    enumName: 'connection_type_enum',
    default: ConnectionType.OTHER,
  })
  connectionType!: ConnectionType;

  @Column({ name: 'provider', type: 'varchar', length: 32, default: 'fused' })
  provider!: string;

  @Column({ name: 'notes', type: 'varchar', length: 280, nullable: true })
  notes!: string | null;

  @Column({ name: 'recorded_at', type: 'timestamptz' })
  recordedAt!: Date;

  @CreateDateColumn({ name: 'received_at', type: 'timestamptz' })
  receivedAt!: Date;
}
