import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BillingCycle,
  PaymentProvider,
  PaymentStatus,
  SubscriptionPlanTier,
  SubscriptionStatus,
  UserRole,
  UserStatus,
} from '@mobiguard/shared-types';
import { AuditService } from '../../audit/audit.service';
import { AuthenticatedUser } from '../../auth/interfaces/authenticated-user.interface';
import { DevicesRepository } from '../../devices/devices.repository';
import { LocationsGateway } from '../../locations/locations.gateway';
import { PaymentEntity } from '../entities/payment.entity';
import { PlanEntity } from '../entities/plan.entity';
import { SubscriptionEntity } from '../entities/subscription.entity';
import { PaymentWebhookVerifier } from '../services/payment-webhook.verifier';
import { SubscriptionsRepository } from '../subscriptions.repository';
import { SubscriptionsService } from '../subscriptions.service';

describe('SubscriptionsService', () => {
  let subscriptionsRepository: jest.Mocked<SubscriptionsRepository>;
  let devicesRepository: jest.Mocked<DevicesRepository>;
  let webhookVerifier: PaymentWebhookVerifier;
  let locationsGateway: jest.Mocked<LocationsGateway>;
  let auditService: jest.Mocked<AuditService>;
  let service: SubscriptionsService;

  const owner: AuthenticatedUser = {
    sub: 'owner-1',
    phoneNumber: '+258841234567',
    role: UserRole.OWNER,
    status: UserStatus.ACTIVE,
  };

  const premiumPlan: PlanEntity = {
    id: 'plan-premium',
    tier: SubscriptionPlanTier.PREMIUM,
    name: 'MobiGuard Premium',
    description: 'Up to 3 devices',
    monthlyPriceMzn: 200,
    annualPriceMzn: 2000,
    maxDevices: 3,
    historyDays: 90,
    includesRecoveryCenter: true,
    isPublicCheckout: true,
    isActive: true,
    createdAt: new Date(),
  };

  beforeEach(() => {
    subscriptionsRepository = {
      findAllActivePlans: jest.fn(),
      findPlanByTier: jest.fn().mockResolvedValue(premiumPlan),
      findPlanById: jest.fn(),
      findActiveSubscriptionByUserId: jest.fn(),
      findLatestSubscriptionByUserId: jest.fn(),
      findSubscriptionById: jest.fn(),
      cancelActiveSubscriptionsForUser: jest.fn().mockResolvedValue(undefined),
      createSubscription: jest.fn(),
      updateSubscription: jest.fn(),
      createPayment: jest.fn(),
      findPaymentByProviderReference: jest.fn(),
      updatePaymentStatus: jest.fn(),
      findPaymentsByUserId: jest.fn(),
    } as unknown as jest.Mocked<SubscriptionsRepository>;

    devicesRepository = {
      findPaginated: jest.fn().mockResolvedValue({ items: [], total: 1 }),
    } as unknown as jest.Mocked<DevicesRepository>;

    const configService = {
      get: jest.fn((key: string, fallback: unknown) => {
        if (key === 'NODE_ENV') return 'test';
        if (key === 'PAYMENT_WEBHOOK_SECRET') {
          return 'test-payment-webhook-hmac-secret-32c';
        }
        return fallback;
      }),
    } as unknown as ConfigService;

    webhookVerifier = new PaymentWebhookVerifier(configService);
    locationsGateway = {
      emitSubscriptionUpdated: jest.fn(),
    } as unknown as jest.Mocked<LocationsGateway>;
    auditService = {
      record: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<AuditService>;

    service = new SubscriptionsService(
      subscriptionsRepository,
      devicesRepository,
      webhookVerifier,
      locationsGateway,
      auditService,
    );
  });

  it('rejects webhook confirmations with invalid HMAC signature', async () => {
    await expect(
      service.handleProviderWebhook(PaymentProvider.MPESA, 'deadbeef', {
        providerReference: 'MPESA-1234',
        status: PaymentStatus.CONFIRMED,
        amountMzn: 200,
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('activates subscription only upon verified HMAC webhook confirmation', async () => {
    subscriptionsRepository.findPaymentByProviderReference.mockResolvedValue({
      id: 'pay-1',
      userId: 'owner-1',
      subscriptionId: 'sub-1',
      planId: 'plan-premium',
      provider: PaymentProvider.MPESA,
      amountMzn: 200,
      status: PaymentStatus.PENDING,
      providerReference: 'MPESA-ABC123',
      subscription: {
        id: 'sub-1',
        billingCycle: BillingCycle.MONTHLY,
      } as SubscriptionEntity,
    } as PaymentEntity);

    subscriptionsRepository.updatePaymentStatus.mockResolvedValue({
      id: 'pay-1',
      status: PaymentStatus.CONFIRMED,
    } as PaymentEntity);

    subscriptionsRepository.updateSubscription.mockResolvedValue({
      id: 'sub-1',
      status: SubscriptionStatus.ACTIVE,
      plan: premiumPlan,
    } as SubscriptionEntity);

    const sig = webhookVerifier.signPayload(
      PaymentProvider.MPESA,
      'MPESA-ABC123',
      PaymentStatus.CONFIRMED,
      200,
    );

    const res = await service.handleProviderWebhook(
      PaymentProvider.MPESA,
      sig,
      {
        providerReference: 'MPESA-ABC123',
        status: PaymentStatus.CONFIRMED,
        amountMzn: 200,
      },
    );

    expect(res.processed).toBe(true);
    expect(subscriptionsRepository.updateSubscription).toHaveBeenCalledWith(
      'sub-1',
      expect.objectContaining({ status: SubscriptionStatus.ACTIVE }),
    );
    expect(locationsGateway.emitSubscriptionUpdated).toHaveBeenCalledTimes(1);
  });

  it('creates checkout in PENDING_PAYMENT state without prematurely activating subscription', async () => {
    subscriptionsRepository.createSubscription.mockResolvedValue({
      id: 'sub-1',
      status: SubscriptionStatus.PENDING_PAYMENT,
    } as SubscriptionEntity);
    subscriptionsRepository.createPayment.mockResolvedValue({
      id: 'pay-1',
      status: PaymentStatus.PENDING,
      amountMzn: 200,
      providerReference: 'MPESA-REF1',
    } as PaymentEntity);

    const res = await service.createCheckout(owner, {
      planTier: SubscriptionPlanTier.PREMIUM,
      billingCycle: BillingCycle.MONTHLY,
      provider: PaymentProvider.MPESA,
      payerPhone: '+258841234567',
    });

    expect(res.subscription.status).toBe(SubscriptionStatus.PENDING_PAYMENT);
    expect(res.payment.status).toBe(PaymentStatus.PENDING);
  });
});
