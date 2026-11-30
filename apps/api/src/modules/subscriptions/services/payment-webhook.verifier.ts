import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentProvider, PaymentStatus } from '@mobiguard/shared-types';

@Injectable()
export class PaymentWebhookVerifier {
  private readonly webhookSecret: string;

  constructor(configService: ConfigService) {
    const nodeEnv = configService.get<string>('NODE_ENV', 'development');
    const configured = configService.get<string>('PAYMENT_WEBHOOK_SECRET', '');

    if (nodeEnv === 'production' && configured.length < 32) {
      throw new Error(
        'PAYMENT_WEBHOOK_SECRET must be at least 32 characters in production.',
      );
    }

    this.webhookSecret =
      configured.length >= 16
        ? configured
        : randomBytes(32).toString('hex');
  }

  signPayload(
    provider: PaymentProvider,
    providerReference: string,
    status: PaymentStatus,
    amountMzn: number,
  ): string {
    return createHmac('sha256', this.webhookSecret)
      .update(`${provider}:${providerReference}:${status}:${amountMzn}`)
      .digest('hex');
  }

  verifySignature(
    signatureHeader: string | undefined,
    provider: PaymentProvider,
    providerReference: string,
    status: PaymentStatus,
    amountMzn: number,
  ): boolean {
    if (!signatureHeader || !/^[a-f0-9]{64}$/i.test(signatureHeader.trim())) {
      return false;
    }

    const expected = Buffer.from(
      this.signPayload(provider, providerReference, status, amountMzn),
      'hex',
    );
    const provided = Buffer.from(signatureHeader.trim().toLowerCase(), 'hex');
    if (expected.length !== provided.length) {
      return false;
    }

    return timingSafeEqual(expected, provided);
  }
}
