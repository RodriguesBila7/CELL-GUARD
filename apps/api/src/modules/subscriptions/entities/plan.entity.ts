import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { SubscriptionPlanTier } from '@mobiguard/shared-types';

@Entity('plans')
export class PlanEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('uq_plans_tier', { unique: true })
  @Column({
    name: 'tier',
    type: 'enum',
    enum: SubscriptionPlanTier,
    enumName: 'subscription_plan_tier_enum',
  })
  tier!: SubscriptionPlanTier;

  @Column({ name: 'name', type: 'varchar', length: 80 })
  name!: string;

  @Column({ name: 'description', type: 'varchar', length: 255 })
  description!: string;

  @Column({ name: 'monthly_price_mzn', type: 'integer' })
  monthlyPriceMzn!: number;

  @Column({ name: 'annual_price_mzn', type: 'integer' })
  annualPriceMzn!: number;

  @Column({ name: 'max_devices', type: 'integer' })
  maxDevices!: number;

  @Column({ name: 'history_days', type: 'integer' })
  historyDays!: number;

  @Column({ name: 'includes_recovery_center', type: 'boolean', default: true })
  includesRecoveryCenter!: boolean;

  @Column({ name: 'is_public_checkout', type: 'boolean', default: true })
  isPublicCheckout!: boolean;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
