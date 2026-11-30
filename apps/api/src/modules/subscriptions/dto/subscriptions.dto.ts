import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  BillingCycle,
  PaymentProvider,
  PaymentStatus,
  SubscriptionPlanTier,
} from '@mobiguard/shared-types';

export class CreateSubscriptionDto {
  @ApiProperty({ enum: SubscriptionPlanTier, example: SubscriptionPlanTier.FREE })
  @IsEnum(SubscriptionPlanTier)
  planTier!: SubscriptionPlanTier;

  @ApiPropertyOptional({ enum: BillingCycle, default: BillingCycle.MONTHLY })
  @IsOptional()
  @IsEnum(BillingCycle)
  billingCycle: BillingCycle = BillingCycle.MONTHLY;
}

export class CreateCheckoutDto {
  @ApiProperty({ enum: SubscriptionPlanTier, example: SubscriptionPlanTier.PREMIUM })
  @IsEnum(SubscriptionPlanTier)
  planTier!: SubscriptionPlanTier;

  @ApiPropertyOptional({ enum: BillingCycle, default: BillingCycle.MONTHLY })
  @IsOptional()
  @IsEnum(BillingCycle)
  billingCycle: BillingCycle = BillingCycle.MONTHLY;

  @ApiProperty({ enum: PaymentProvider, example: PaymentProvider.MPESA })
  @IsEnum(PaymentProvider)
  provider!: PaymentProvider;

  @ApiPropertyOptional({
    example: '+258841234567',
    description: 'Payer mobile wallet phone number for M-Pesa / e-Mola / mKesh',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  payerPhone?: string;
}

export class PaymentWebhookDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  providerReference!: string;

  @ApiProperty({ enum: [PaymentStatus.CONFIRMED, PaymentStatus.FAILED, PaymentStatus.CANCELLED] })
  @IsEnum([
    PaymentStatus.CONFIRMED,
    PaymentStatus.FAILED,
    PaymentStatus.CANCELLED,
  ])
  status!:
    | PaymentStatus.CONFIRMED
    | PaymentStatus.FAILED
    | PaymentStatus.CANCELLED;

  @ApiProperty({ example: 200 })
  @IsInt()
  @Min(0)
  amountMzn!: number;
}

export class PaginationQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;
}
