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
import { PaymentProvider, PaymentStatus } from '@mobiguard/shared-types';
import { UserEntity } from '../../users/entities/user.entity';
import { PlanEntity } from './plan.entity';
import { SubscriptionEntity } from './subscription.entity';

@Entity('payments')
export class PaymentEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('idx_payments_user_id')
  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: UserEntity;

  @Column({ name: 'subscription_id', type: 'uuid' })
  subscriptionId!: string;

  @ManyToOne(() => SubscriptionEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'subscription_id' })
  subscription!: SubscriptionEntity;

  @Column({ name: 'plan_id', type: 'uuid' })
  planId!: string;

  @ManyToOne(() => PlanEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'plan_id' })
  plan!: PlanEntity;

  @Column({
    name: 'provider',
    type: 'enum',
    enum: PaymentProvider,
    enumName: 'payment_provider_enum',
  })
  provider!: PaymentProvider;

  @Column({ name: 'amount_mzn', type: 'integer' })
  amountMzn!: number;

  @Column({ name: 'currency', type: 'varchar', length: 8, default: 'MZN' })
  currency!: string;

  @Column({
    name: 'status',
    type: 'enum',
    enum: PaymentStatus,
    enumName: 'payment_status_enum',
    default: PaymentStatus.PENDING,
  })
  status!: PaymentStatus;

  @Index('uq_payments_provider_reference', { unique: true })
  @Column({ name: 'provider_reference', type: 'varchar', length: 120 })
  providerReference!: string;

  @Column({ name: 'checkout_metadata', type: 'jsonb', nullable: true })
  checkoutMetadata!: Record<string, unknown> | null;

  @Column({ name: 'confirmed_at', type: 'timestamptz', nullable: true })
  confirmedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
