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
import { DeviceIdentifierType } from '@mobiguard/shared-types';
import { DeviceEntity } from '../../devices/entities/device.entity';

@Entity('device_identifiers')
export class DeviceIdentifierEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('idx_device_identifiers_device_id')
  @Column({ name: 'device_id', type: 'uuid' })
  deviceId!: string;

  @ManyToOne(() => DeviceEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id' })
  device!: DeviceEntity;

  @Column({
    name: 'identifier_type',
    type: 'enum',
    enum: DeviceIdentifierType,
    enumName: 'device_identifier_type_enum',
  })
  identifierType!: DeviceIdentifierType;

  @Column({ name: 'encrypted_value', type: 'text' })
  encryptedValue!: string;

  @Index('uq_device_identifiers_active_lookup', {
    unique: true,
    where: '"is_active" = true',
  })
  @Column({ name: 'lookup_hash', type: 'varchar', length: 64 })
  lookupHash!: string;

  @Column({ name: 'masked_value', type: 'varchar', length: 64 })
  maskedValue!: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
