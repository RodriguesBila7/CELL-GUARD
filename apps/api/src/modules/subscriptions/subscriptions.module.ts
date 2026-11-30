import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DevicesCoreModule } from '../devices/devices-core.module';
import { LocationsModule } from '../locations/locations.module';
import { PaymentEntity } from './entities/payment.entity';
import { PlanEntity } from './entities/plan.entity';
import { SubscriptionEntity } from './entities/subscription.entity';
import { PaymentsController } from './payments.controller';
import { PaymentWebhookVerifier } from './services/payment-webhook.verifier';
import { SubscriptionsController } from './subscriptions.controller';
import { SubscriptionsRepository } from './subscriptions.repository';
import { SubscriptionsService } from './subscriptions.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([PlanEntity, SubscriptionEntity, PaymentEntity]),
    DevicesCoreModule,
    LocationsModule,
  ],
  controllers: [SubscriptionsController, PaymentsController],
  providers: [
    SubscriptionsRepository,
    PaymentWebhookVerifier,
    SubscriptionsService,
  ],
  exports: [SubscriptionsService, PaymentWebhookVerifier],
})
export class SubscriptionsModule {}
