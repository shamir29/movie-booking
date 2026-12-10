import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentProvider } from '@prisma/client';
import { createHmac, randomUUID } from 'crypto';
import {
  CreateOrderResult,
  IPaymentProvider,
  RefundResult,
} from './payment-provider.interface';

@Injectable()
export class MockPaymentProvider implements IPaymentProvider {
  readonly providerName = PaymentProvider.MOCK;
  private readonly webhookSecret: string;

  constructor(private readonly configService: ConfigService) {
    this.webhookSecret =
      this.configService.get<string>('RAZORPAY_WEBHOOK_SECRET') ||
      'mock_webhook_secret';
  }

  async createOrder(
    amountPaise: number,
    _receipt: string,
  ): Promise<CreateOrderResult> {
    return {
      orderId: `order_mock_${randomUUID().replace(/-/g, '').slice(0, 14)}`,
      amount: amountPaise,
      currency: 'INR',
      provider: this.providerName,
    };
  }

  verifyPayment(
    _orderId: string,
    paymentId: string,
    signature: string,
  ): boolean {
    return paymentId.startsWith('pay_mock_') && signature.length > 0;
  }

  verifyWebhookSignature(rawBody: string, signature: string): boolean {
    if (signature === 'mock-valid-signature') return true;
    const expected = createHmac('sha256', this.webhookSecret)
      .update(rawBody)
      .digest('hex');
    return expected === signature;
  }

  async refundPayment(
    _paymentId: string,
    _amountPaise: number,
  ): Promise<RefundResult> {
    return {
      refundId: `rfnd_mock_${randomUUID().replace(/-/g, '').slice(0, 14)}`,
      status: 'processed',
    };
  }
}
