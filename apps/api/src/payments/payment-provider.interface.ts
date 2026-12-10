import { PaymentProvider } from '@prisma/client';

export interface CreateOrderResult {
  orderId: string;
  amount: number;
  currency: string;
  provider: PaymentProvider;
}

export interface RefundResult {
  refundId: string;
  status: string;
}

export interface IPaymentProvider {
  readonly providerName: PaymentProvider;
  createOrder(
    amountPaise: number,
    receipt: string,
    notes?: Record<string, string>,
  ): Promise<CreateOrderResult>;
  verifyPayment(
    orderId: string,
    paymentId: string,
    signature: string,
  ): boolean;
  verifyWebhookSignature(rawBody: string, signature: string): boolean;
  refundPayment(paymentId: string, amountPaise: number): Promise<RefundResult>;
}
