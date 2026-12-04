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
  RemoteCommandStatus,
  RemoteCommandType,
} from '@mobiguard/shared-types';
import { DeviceEntity } from '../../devices/entities/device.entity';
import { UserEntity } from '../../users/entities/user.entity';

@Entity('device_remote_commands')
@Index('idx_device_remote_commands_device_status', ['deviceId', 'status'])
export class DeviceRemoteCommandEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('idx_device_remote_commands_device_id')
  @Column({ name: 'device_id', type: 'uuid' })
  deviceId!: string;

  @ManyToOne(() => DeviceEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id' })
  device!: DeviceEntity;

  @Column({ name: 'issued_by_user_id', type: 'uuid' })
  issuedByUserId!: string;

  @ManyToOne(() => UserEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'issued_by_user_id' })
  issuedByUser!: UserEntity;

  @Column({
    name: 'command_type',
    type: 'enum',
    enum: RemoteCommandType,
    enumName: 'remote_command_type_enum',
  })
  commandType!: RemoteCommandType;

  @Column({
    name: 'status',
    type: 'enum',
    enum: RemoteCommandStatus,
    enumName: 'remote_command_status_enum',
    default: RemoteCommandStatus.PENDING,
  })
  status!: RemoteCommandStatus;

  @Column({ name: 'payload', type: 'jsonb', nullable: true })
  payload!: Record<string, unknown> | null;

  @Column({ name: 'acknowledged_at', type: 'timestamptz', nullable: true })
  acknowledgedAt!: Date | null;

  @Column({ name: 'executed_at', type: 'timestamptz', nullable: true })
  executedAt!: Date | null;

  @Column({ name: 'failure_reason', type: 'varchar', length: 280, nullable: true })
  failureReason!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
