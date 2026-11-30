import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  BillingCycle,
  PaymentProvider,
  PaymentStatus,
  SubscriptionPlanTier,
  SubscriptionStatus,
} from '@mobiguard/shared-types';
import { PaymentEntity } from './entities/payment.entity';
import { PlanEntity } from './entities/plan.entity';
import { SubscriptionEntity } from './entities/subscription.entity';

@Injectable()
export class SubscriptionsRepository {
  constructor(
    @InjectRepository(PlanEntity)
    private readonly planRepo: Repository<PlanEntity>,
    @InjectRepository(SubscriptionEntity)
    private readonly subscriptionRepo: Repository<SubscriptionEntity>,
    @InjectRepository(PaymentEntity)
    private readonly paymentRepo: Repository<PaymentEntity>,
  ) {}

  findAllActivePlans(): Promise<PlanEntity[]> {
    return this.planRepo.find({
      where: { isActive: true },
      order: { monthlyPriceMzn: 'ASC', maxDevices: 'ASC' },
    });
  }

  findPlanByTier(tier: SubscriptionPlanTier): Promise<PlanEntity | null> {
    return this.planRepo.findOne({ where: { tier, isActive: true } });
  }

  findPlanById(id: string): Promise<PlanEntity | null> {
    return this.planRepo.findOne({ where: { id } });
  }

  findActiveSubscriptionByUserId(
    userId: string,
  ): Promise<SubscriptionEntity | null> {
    return this.subscriptionRepo.findOne({
      where: { userId, status: SubscriptionStatus.ACTIVE },
      relations: ['plan'],
      order: { createdAt: 'DESC' },
    });
  }

  findLatestSubscriptionByUserId(
    userId: string,
  ): Promise<SubscriptionEntity | null> {
    return this.subscriptionRepo.findOne({
      where: { userId },
      relations: ['plan'],
      order: { createdAt: 'DESC' },
    });
  }

  findSubscriptionById(id: string): Promise<SubscriptionEntity | null> {
    return this.subscriptionRepo.findOne({
      where: { id },
      relations: ['plan'],
    });
  }

  async cancelActiveSubscriptionsForUser(userId: string): Promise<void> {
    await this.subscriptionRepo.update(
      { userId, status: SubscriptionStatus.ACTIVE },
      { status: SubscriptionStatus.CANCELLED },
    );
  }

  async createSubscription(input: {
    userId: string;
    planId: string;
    billingCycle: BillingCycle;
    status: SubscriptionStatus;
    startsAt: Date | null;
    endsAt: Date | null;
  }): Promise<SubscriptionEntity> {
    const entity = this.subscriptionRepo.create(input);
    const saved = await this.subscriptionRepo.save(entity);
    return (await this.findSubscriptionById(saved.id)) ?? saved;
  }

  async updateSubscription(
    id: string,
    updates: Partial<
      Pick<SubscriptionEntity, 'status' | 'startsAt' | 'endsAt'>
    >,
  ): Promise<SubscriptionEntity | null> {
    await this.subscriptionRepo.update({ id }, updates);
    return this.findSubscriptionById(id);
  }

  async createPayment(input: {
    userId: string;
    subscriptionId: string;
    planId: string;
    provider: PaymentProvider;
    amountMzn: number;
    providerReference: string;
    checkoutMetadata: Record<string, unknown> | null;
  }): Promise<PaymentEntity> {
    const entity = this.paymentRepo.create({
      ...input,
      currency: 'MZN',
      status: PaymentStatus.PENDING,
    });
    return this.paymentRepo.save(entity);
  }

  findPaymentByProviderReference(
    provider: PaymentProvider,
    providerReference: string,
  ): Promise<PaymentEntity | null> {
    return this.paymentRepo.findOne({
      where: { provider, providerReference },
      relations: ['plan', 'subscription'],
    });
  }

  async updatePaymentStatus(
    id: string,
    status: PaymentStatus,
    confirmedAt: Date | null,
  ): Promise<PaymentEntity | null> {
    await this.paymentRepo.update({ id }, { status, confirmedAt });
    return this.paymentRepo.findOne({ where: { id }, relations: ['plan'] });
  }

  async findPaymentsByUserId(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{ items: PaymentEntity[]; total: number }> {
    const [items, total] = await this.paymentRepo.findAndCount({
      where: { userId },
      relations: ['plan'],
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { items, total };
  }
}
