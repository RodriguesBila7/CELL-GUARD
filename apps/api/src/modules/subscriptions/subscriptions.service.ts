import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  BillingCycle,
  PaymentProvider,
  PaymentStatus,
  SubscriptionPlanTier,
  SubscriptionStatus,
} from '@mobiguard/shared-types';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { DevicesRepository } from '../devices/devices.repository';
import { LocationsGateway } from '../locations/locations.gateway';
import {
  CreateCheckoutDto,
  CreateSubscriptionDto,
  PaymentWebhookDto,
} from './dto/subscriptions.dto';
import { PaymentWebhookVerifier } from './services/payment-webhook.verifier';
import { SubscriptionsRepository } from './subscriptions.repository';

@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly subscriptionsRepository: SubscriptionsRepository,
    private readonly devicesRepository: DevicesRepository,
    private readonly webhookVerifier: PaymentWebhookVerifier,
    private readonly locationsGateway: LocationsGateway,
    private readonly auditService: AuditService,
  ) {}

  listPlans() {
    return this.subscriptionsRepository.findAllActivePlans();
  }

  async getMySubscription(actor: AuthenticatedUser) {
    const [activeSubscription, latestSubscription, devicePage] =
      await Promise.all([
        this.subscriptionsRepository.findActiveSubscriptionByUserId(actor.sub),
        this.subscriptionsRepository.findLatestSubscriptionByUserId(actor.sub),
        this.devicesRepository.findPaginated({
          ownerUserId: actor.sub,
          page: 1,
          limit: 1,
        }),
      ]);

    const current = activeSubscription ?? latestSubscription;
    return {
      subscription: current,
      activeDeviceCount: devicePage.total,
      maxDevices: current?.plan?.maxDevices ?? 1,
    };
  }

  async subscribe(actor: AuthenticatedUser, dto: CreateSubscriptionDto) {
    const plan = await this.subscriptionsRepository.findPlanByTier(dto.planTier);
    if (!plan) {
      throw new NotFoundException('Subscription plan not found');
    }

    if (!plan.isPublicCheckout && plan.tier === SubscriptionPlanTier.ENTERPRISE) {
      throw new BadRequestException(
        'Enterprise subscriptions require custom contract onboarding',
      );
    }

    if (plan.tier === SubscriptionPlanTier.FREE) {
      await this.subscriptionsRepository.cancelActiveSubscriptionsForUser(
        actor.sub,
      );
      const now = new Date();
      const subscription = await this.subscriptionsRepository.createSubscription({
        userId: actor.sub,
        planId: plan.id,
        billingCycle: dto.billingCycle,
        status: SubscriptionStatus.ACTIVE,
        startsAt: now,
        endsAt: null,
      });

      await this.auditService.record({
        actorUserId: actor.sub,
        action: 'SUBSCRIPTION_ACTIVATED',
        resourceType: 'subscription',
        resourceId: subscription.id,
        metadata: { tier: plan.tier },
      });

      this.locationsGateway.emitSubscriptionUpdated(actor.sub, subscription);
      return subscription;
    }

    // Paid plans stay PENDING_PAYMENT until verified via provider webhook.
    return this.subscriptionsRepository.createSubscription({
      userId: actor.sub,
      planId: plan.id,
      billingCycle: dto.billingCycle,
      status: SubscriptionStatus.PENDING_PAYMENT,
      startsAt: null,
      endsAt: null,
    });
  }

  async createCheckout(actor: AuthenticatedUser, dto: CreateCheckoutDto) {
    const plan = await this.subscriptionsRepository.findPlanByTier(dto.planTier);
    if (!plan) {
      throw new NotFoundException('Subscription plan not found');
    }

    if (plan.tier === SubscriptionPlanTier.FREE) {
      throw new BadRequestException(
        'Free plan does not require payment checkout; use POST /subscriptions',
      );
    }
    if (!plan.isPublicCheckout) {
      throw new BadRequestException(
        'Selected plan requires custom enterprise contracting',
      );
    }

    const amountMzn =
      dto.billingCycle === BillingCycle.ANNUAL
        ? plan.annualPriceMzn
        : plan.monthlyPriceMzn;

    const subscription = await this.subscriptionsRepository.createSubscription({
      userId: actor.sub,
      planId: plan.id,
      billingCycle: dto.billingCycle,
      status: SubscriptionStatus.PENDING_PAYMENT,
      startsAt: null,
      endsAt: null,
    });

    const providerReference = `${dto.provider}-${randomBytes(6).toString('hex').toUpperCase()}`;
    const payment = await this.subscriptionsRepository.createPayment({
      userId: actor.sub,
      subscriptionId: subscription.id,
      planId: plan.id,
      provider: dto.provider,
      amountMzn,
      providerReference,
      checkoutMetadata: dto.payerPhone ? { payerPhone: dto.payerPhone } : null,
    });

    await this.auditService.record({
      actorUserId: actor.sub,
      action: 'PAYMENT_CHECKOUT_INITIATED',
      resourceType: 'payment',
      resourceId: payment.id,
      metadata: {
        provider: dto.provider,
        amountMzn,
        tier: plan.tier,
      },
    });

    return {
      payment,
      subscription,
    };
  }

  async handleProviderWebhook(
    provider: PaymentProvider,
    signatureHeader: string | undefined,
    dto: PaymentWebhookDto,
  ) {
    const signatureValid = this.webhookVerifier.verifySignature(
      signatureHeader,
      provider,
      dto.providerReference,
      dto.status,
      dto.amountMzn,
    );
    if (!signatureValid) {
      throw new UnauthorizedException('Invalid payment webhook signature');
    }

    const payment =
      await this.subscriptionsRepository.findPaymentByProviderReference(
        provider,
        dto.providerReference,
      );
    if (!payment) {
      throw new NotFoundException('Payment reference not found');
    }

    if (payment.amountMzn !== dto.amountMzn) {
      throw new ConflictException('Payment amount mismatch');
    }

    if (payment.status === PaymentStatus.CONFIRMED) {
      return { processed: true, idempotent: true, payment };
    }

    const now = new Date();
    const updatedPayment = await this.subscriptionsRepository.updatePaymentStatus(
      payment.id,
      dto.status,
      dto.status === PaymentStatus.CONFIRMED ? now : null,
    );

    if (dto.status === PaymentStatus.CONFIRMED) {
      await this.subscriptionsRepository.cancelActiveSubscriptionsForUser(
        payment.userId,
      );

      const durationDays =
        payment.subscription?.billingCycle === BillingCycle.ANNUAL ? 365 : 30;
      const endsAt = new Date(now.getTime() + durationDays * 86_400_000);

      const activatedSub =
        await this.subscriptionsRepository.updateSubscription(
          payment.subscriptionId,
          {
            status: SubscriptionStatus.ACTIVE,
            startsAt: now,
            endsAt,
          },
        );

      await this.auditService.record({
        actorUserId: payment.userId,
        action: 'PAYMENT_CONFIRMED_WEBHOOK',
        resourceType: 'payment',
        resourceId: payment.id,
        metadata: {
          provider,
          providerReference: payment.providerReference,
          amountMzn: payment.amountMzn,
        },
      });

      this.locationsGateway.emitSubscriptionUpdated(payment.userId, activatedSub);
      return { processed: true, payment: updatedPayment, subscription: activatedSub };
    }

    await this.subscriptionsRepository.updateSubscription(
      payment.subscriptionId,
      { status: SubscriptionStatus.CANCELLED },
    );

    await this.auditService.record({
      actorUserId: payment.userId,
      action: 'PAYMENT_FAILED_WEBHOOK',
      resourceType: 'payment',
      resourceId: payment.id,
      metadata: { provider, status: dto.status },
    });

    return { processed: true, payment: updatedPayment };
  }

  async getPaymentHistory(
    actor: AuthenticatedUser,
    page: number,
    limit: number,
  ) {
    const { items, total } =
      await this.subscriptionsRepository.findPaymentsByUserId(
        actor.sub,
        page,
        limit,
      );
    return { items, total, page, limit };
  }
}
