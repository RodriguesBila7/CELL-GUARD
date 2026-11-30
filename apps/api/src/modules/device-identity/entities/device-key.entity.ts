import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { DeviceKeyAlgorithm, DeviceKeyStatus } from '@mobiguard/shared-types';
import { DeviceEntity } from '../../devices/entities/device.entity';

@Index('uq_device_keys_device_version', ['deviceId', 'keyVersion'], {
  unique: true,
})
@Entity('device_keys')
export class DeviceKeyEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('idx_device_keys_device_id')
  @Column({ name: 'device_id', type: 'uuid' })
  deviceId!: string;

  @ManyToOne(() => DeviceEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id' })
  device!: DeviceEntity;

  @Column({ name: 'key_version', type: 'integer' })
  keyVersion!: number;

  @Column({
    name: 'algorithm',
    type: 'enum',
    enum: DeviceKeyAlgorithm,
    enumName: 'device_key_algorithm_enum',
  })
  algorithm!: DeviceKeyAlgorithm;

  @Column({ name: 'public_key_pem', type: 'text' })
  publicKeyPem!: string;

  @Index('idx_device_keys_fingerprint')
  @Column({ name: 'fingerprint_sha256', type: 'varchar', length: 64 })
  fingerprintSha256!: string;

  @Column({
    name: 'status',
    type: 'enum',
    enum: DeviceKeyStatus,
    enumName: 'device_key_status_enum',
    default: DeviceKeyStatus.ACTIVE,
  })
  status!: DeviceKeyStatus;

  @Column({ name: 'last_verified_at', type: 'timestamptz', nullable: true })
  lastVerifiedAt!: Date | null;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
