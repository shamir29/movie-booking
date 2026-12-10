import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentProvider } from '@prisma/client';
import { createHmac, timingSafeEqual } from 'crypto';
import Razorpay from 'razorpay';
import { withRetryAndTimeout } from '../common/utils/resilient-call';
import {
  CreateOrderResult,
  IPaymentProvider,
  RefundResult,
} from './payment-provider.interface';

@Injectable()
export class RazorpayPaymentProvider implements IPaymentProvider {
  readonly providerName = PaymentProvider.RAZORPAY;
  private readonly logger = new Logger(RazorpayPaymentProvider.name);
  private readonly client: Razorpay | null = null;
  private readonly keySecret: string;
  private readonly webhookSecret: string;

  constructor(private readonly configService: ConfigService) {
    const keyId = this.configService.get<string>('RAZORPAY_KEY_ID') || '';
    this.keySecret =
      this.configService.get<string>('RAZORPAY_KEY_SECRET') || '';
    this.webhookSecret =
      this.configService.get<string>('RAZORPAY_WEBHOOK_SECRET') || '';

    if (keyId && this.keySecret) {
      this.client = new Razorpay({
        key_id: keyId,
        key_secret: this.keySecret,
      });
    }
  }

  async createOrder(
    amountPaise: number,
    receipt: string,
    notes?: Record<string, string>,
  ): Promise<CreateOrderResult> {
    if (!this.client) {
      throw new Error('Razorpay credentials are not configured');
    }
    const order = await withRetryAndTimeout(
      () =>
        this.client!.orders.create({
          amount: amountPaise,
          currency: 'INR',
          receipt,
          notes,
        }),
      { timeoutMs: 8000, retries: 2, label: 'Razorpay createOrder', logger: this.logger },
    );
    return {
      orderId: order.id,
      amount: Number(order.amount),
      currency: order.currency,
      provider: this.providerName,
    };
  }

  verifyPayment(orderId: string, paymentId: string, signature: string): boolean {
    if (!this.keySecret) return false;
    const expected = createHmac('sha256', this.keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signature, 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  }

  verifyWebhookSignature(rawBody: string, signature: string): boolean {
    if (!this.webhookSecret || !signature) return false;
    const expected = createHmac('sha256', this.webhookSecret)
      .update(rawBody)
      .digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signature, 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  }

  async refundPayment(
    paymentId: string,
    amountPaise: number,
  ): Promise<RefundResult> {
    if (!this.client) {
      this.logger.warn('Razorpay client unavailable; cannot refund');
      throw new Error('Razorpay credentials are not configured');
    }
    const refund = await withRetryAndTimeout(
      () =>
        this.client!.payments.refund(paymentId, {
          amount: amountPaise,
        }),
      { timeoutMs: 8000, retries: 2, label: 'Razorpay refundPayment', logger: this.logger },
    );
    return {
      refundId: refund.id,
      status: refund.status || 'processed',
    };
  }
}
