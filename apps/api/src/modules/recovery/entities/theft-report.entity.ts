import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { DeviceEntity } from '../../devices/entities/device.entity';
import { UserEntity } from '../../users/entities/user.entity';

@Entity('theft_reports')
export class TheftReportEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('idx_theft_reports_device_id')
  @Column({ name: 'device_id', type: 'uuid' })
  deviceId!: string;

  @ManyToOne(() => DeviceEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id' })
  device!: DeviceEntity;

  @Column({ name: 'reporter_user_id', type: 'uuid' })
  reporterUserId!: string;

  @ManyToOne(() => UserEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'reporter_user_id' })
  reporter!: UserEntity;

  @Column({ name: 'incident_at', type: 'timestamptz' })
  incidentAt!: Date;

  @Column({ name: 'description', type: 'text' })
  description!: string;

  @Column({
    name: 'last_known_location_note',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  lastKnownLocationNote!: string | null;

  @Column({
    name: 'police_report_reference',
    type: 'varchar',
    length: 120,
    nullable: true,
  })
  policeReportReference!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
