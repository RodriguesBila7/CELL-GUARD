import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { DeviceEntity } from '../../devices/entities/device.entity';

@Entity('device_sim_profiles')
@Index('uq_device_sim_profiles_device_slot', ['deviceId', 'simSlotIndex'], {
  unique: true,
})
export class DeviceSimProfileEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('idx_device_sim_profiles_device_id')
  @Column({ name: 'device_id', type: 'uuid' })
  deviceId!: string;

  @ManyToOne(() => DeviceEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id' })
  device!: DeviceEntity;

  @Column({ name: 'sim_slot_index', type: 'integer', default: 0 })
  simSlotIndex!: number;

  @Column({ name: 'carrier_name', type: 'varchar', length: 80 })
  carrierName!: string;

  @Column({ name: 'country_iso', type: 'varchar', length: 8, nullable: true })
  countryIso!: string | null;

  @Column({ name: 'iccid_masked', type: 'varchar', length: 32 })
  iccidMasked!: string;

  @Column({ name: 'sim_fingerprint_sha256', type: 'varchar', length: 64 })
  simFingerprintSha256!: string;

  @Column({ name: 'sim_state', type: 'varchar', length: 32, default: 'READY' })
  simState!: string;

  @Column({ name: 'change_detected_count', type: 'integer', default: 0 })
  changeDetectedCount!: number;

  @Column({ name: 'last_changed_at', type: 'timestamptz', nullable: true })
  lastChangedAt!: Date | null;

  @Column({ name: 'last_reported_at', type: 'timestamptz' })
  lastReportedAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
