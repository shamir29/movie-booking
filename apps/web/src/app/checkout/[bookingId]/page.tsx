'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Copy,
  CreditCard,
  Info,
  Smartphone,
  Tag,
  Wallet,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { applyCouponSchema, SeatSnapshotItem } from '@lumora/shared';
import { api, ApiError } from '@/lib/api';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatShowDate, formatShowTime } from '@/lib/utils';
import { AuthGuard } from '@/components/auth-guard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge, Card, Skeleton } from '@/components/ui/primitives';
import { FormField } from '@/components/ui/form-field';
import { AnimatedPrice } from '@/components/ui/animated-number';

interface BookingDetails {
  id: string;
  bookingCode: string;
  status: string;
  seatSnapshot: SeatSnapshotItem[];
  subtotalAmount: number;
  convenienceFee: number;
  discountAmount: number;
  totalAmount: number;
  lockExpiresAt: string;
  serverNow?: string;
  coupon?: { code: string; description: string } | null;
  show: {
    id: string;
    startTime: string;
    format: string;
    language: string;
    movie: { title: string; posterUrl: string };
    screen: { name: string; theatre: { name: string; city: string } };
  };
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

function detectCardBrand(digits: string): 'VISA' | 'MASTERCARD' | 'RUPAY' | 'AMEX' | null {
  if (!digits) return null;
  if (/^4/.test(digits)) return 'VISA';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'MASTERCARD';
  if (/^3[47]/.test(digits)) return 'AMEX';
  if (/^(60|65|81|82|508)/.test(digits)) return 'RUPAY';
  return null;
}

function formatCardNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatCardExpiry(raw: string, prev: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length === 0) return '';
  if (digits.length === 1 && Number(digits) > 1) {
    return `0${digits}/`;
  }
  if (digits.length === 2) {
    if (prev.endsWith('/') && raw.length < prev.length) {
      return digits;
    }
    return `${digits}/`;
  }
  if (digits.length > 2) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  return digits;
}

function isValidLuhn(digits: string): boolean {
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

function validateCardDetails(fields: {
  number: string;
  expiry: string;
  cvv: string;
  name: string;
}): { number?: string; expiry?: string; cvv?: string; name?: string } {
  const errs: { number?: string; expiry?: string; cvv?: string; name?: string } =
    {};
  const digits = fields.number.replace(/\D/g, '');
  const brand = detectCardBrand(digits);
  const expectedMinLen = brand === 'AMEX' ? 15 : 16;

  if (digits.length < expectedMinLen || !isValidLuhn(digits)) {
    errs.number = `Enter a valid ${expectedMinLen}-digit card number`;
  }

  const expiryMatch = /^(\d{2})\/(\d{2})$/.exec(fields.expiry);
  if (!expiryMatch) {
    errs.expiry = 'Use MM/YY format';
  } else {
    const month = Number(expiryMatch[1]);
    const year = 2000 + Number(expiryMatch[2]);
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    if (month < 1 || month > 12) {
      errs.expiry = 'Invalid month (01-12)';
    } else if (
      year < currentYear ||
      (year === currentYear && month < currentMonth)
    ) {
      errs.expiry = 'Card has expired';
    }
  }

  const expectedCvvLen = brand === 'AMEX' ? 4 : 3;
  if (!/^\d{3,4}$/.test(fields.cvv) || fields.cvv.length < expectedCvvLen) {
    errs.cvv = `Enter ${expectedCvvLen}-digit CVV`;
  }

  if (fields.name.trim().length < 2) {
    errs.name = 'Enter cardholder name';
  }

  return errs;
}

export default function CheckoutPage() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const [paying, setPaying] = useState(false);
  const payingRef = useRef(false);
  const [paymentTab, setPaymentTab] = useState<
    'upi' | 'card' | 'netbanking' | 'wallet'
  >('upi');
  const [upiApp, setUpiApp] = useState<'GPay' | 'PhonePe' | 'Paytm'>('GPay');
  const [upiId, setUpiId] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardName, setCardName] = useState('');
  const [cardErrors, setCardErrors] = useState<{
    number?: string;
    expiry?: string;
    cvv?: string;
    name?: string;
  }>({});
  const [selectedBank, setSelectedBank] = useState<
    'HDFC Bank' | 'ICICI Bank' | 'SBI' | 'Axis Bank' | 'Kotak Mahindra'
  >('HDFC Bank');
  const [selectedWallet, setSelectedWallet] = useState<
    'Amazon Pay' | 'Paytm Wallet' | 'PhonePe Wallet'
  >('Amazon Pay');
  const isTestMode = process.env.NEXT_PUBLIC_PAYMENT_PROVIDER !== 'razorpay';
  const [secondsLeft, setSecondsLeft] = useState<number>(300);
  const expiredRedirectedRef = useRef(false);

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting: applyingCoupon },
  } = useForm<{ code: string }>({
    resolver: zodResolver(applyCouponSchema),
    defaultValues: { code: '' },
  });

  const {
    data: booking,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['booking', bookingId],
    queryFn: () => api.get<BookingDetails>(`/bookings/${bookingId}`),
  });

  useEffect(() => {
    if (!booking?.lockExpiresAt) return;
    const serverOffsetMs = booking.serverNow
      ? new Date(booking.serverNow).getTime() - Date.now()
      : 0;
    const expiresMs = new Date(booking.lockExpiresAt).getTime();

    const tick = () => {
      const serverNowMs = Date.now() + serverOffsetMs;
      const diff = Math.max(0, Math.floor((expiresMs - serverNowMs) / 1000));
      setSecondsLeft(diff);
      if (
        diff === 0 &&
        booking.status === 'PENDING' &&
        !expiredRedirectedRef.current
      ) {
        expiredRedirectedRef.current = true;
        toast.error('Your seat hold expired');
        router.push(`/shows/${booking.show.id}/seats`);
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [booking, router]);

  const onApplyCoupon = async (values: { code: string }) => {
    try {
      await api.post(`/bookings/${bookingId}/apply-coupon`, {
        code: values.code,
      });
      toast.success(`Coupon ${values.code} applied!`);
      await refetch();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Invalid coupon';
      setError('code', { message: err instanceof ApiError ? err.errors?.code?.[0] || msg : msg });
      toast.error(msg);
    }
  };

  const handleReleaseAndBack = async () => {
    try {
      await api.post(`/bookings/${bookingId}/release`, {});
    } catch {
      // ignore
    }
    if (booking) {
      router.push(`/shows/${booking.show.id}/seats`);
    } else {
      router.back();
    }
  };

  const handlePayment = async (simulateMockSuccess = true) => {
    if (!booking || paying || payingRef.current) return;
    if (paymentTab === 'card' && simulateMockSuccess) {
      const validationErrors = validateCardDetails({
        number: cardNumber,
        expiry: cardExpiry,
        cvv: cardCvv,
        name: cardName,
      });
      if (Object.keys(validationErrors).length > 0) {
        setCardErrors(validationErrors);
        toast.error('Please enter valid card details');
        return;
      }
      setCardErrors({});
    }
    payingRef.current = true;
    setPaying(true);
    try {
      const order = await api.post<{
        orderId: string;
        amount: number;
        currency: string;
        provider: 'MOCK' | 'RAZORPAY';
        razorpayKeyId: string | null;
      }>('/payments/create-order', { bookingId: booking.id });

      if (order.provider === 'MOCK') {
        const res = await api.post<{ status: string }>(
          '/payments/mock/confirm',
          {
            bookingId: booking.id,
            orderId: order.orderId,
            succeed: simulateMockSuccess,
          },
        );
        if (!simulateMockSuccess || res.status === 'FAILED') {
          toast.error('Payment failed — seats released');
          router.push(`/shows/${booking.show.id}/seats`);
          return;
        }
        await queryClient.invalidateQueries({ queryKey: ['booking', booking.id] });
        await queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
        toast.success('Seats confirmed!');
        router.push(`/bookings/${booking.id}/success`);
        return;
      }

      if (!window.Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://checkout.razorpay.com/v1/checkout.js';
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('Failed to load Razorpay'));
          document.body.appendChild(script);
        });
      }

      const rzp = new window.Razorpay!({
        key: order.razorpayKeyId,
        amount: order.amount,
        currency: order.currency,
        name: 'CineVerse',
        description: `${booking.show.movie.title} (${booking.bookingCode})`,
        order_id: order.orderId,
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          await api.post('/payments/verify', {
            bookingId: booking.id,
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          });
          await queryClient.invalidateQueries({ queryKey: ['booking', booking.id] });
          await queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
          toast.success('Payment verified & seats confirmed!');
          router.push(`/bookings/${booking.id}/success`);
        },
        theme: { color: '#2563EB' },
      });
      rzp.open();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Payment error');
    } finally {
      payingRef.current = false;
      setPaying(false);
    }
  };

  if (isLoading || !booking) {
    return (
      <AuthGuard>
        <div className="mx-auto max-w-4xl px-4 py-12">
          <Skeleton className="h-96 w-full" />
        </div>
      </AuthGuard>
    );
  }

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const ringCircumference = 2 * Math.PI * 16;
  const ringOffset =
    ringCircumference * (1 - Math.min(1, secondsLeft / 300));

  return (
    <AuthGuard>
      <div className="mx-auto max-w-6xl px-4 py-8 pb-20 sm:px-6">
        {/* SVG Countdown Ring Banner */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-brand/25 bg-surface px-5 py-3.5 shadow-card">
          <div className="flex items-center gap-3">
            <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
              <circle
                cx="20"
                cy="20"
                r="16"
                fill="none"
                stroke="currentColor"
                className="text-brand/15"
                strokeWidth="3"
              />
              <circle
                cx="20"
                cy="20"
                r="16"
                fill="none"
                stroke="currentColor"
                className="text-brand"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                transform="rotate(-90 20 20)"
              />
            </svg>
            <div>
              <p className="text-sm font-semibold text-ink">
                Seats Held Exclusively
              </p>
              <p className="text-xs text-ink-secondary">
                Complete payment before your 5-minute seat lock releases
              </p>
            </div>
          </div>
          <span className="rounded-xl bg-brand/10 px-3 py-1 font-mono text-lg font-bold text-brand">
            {mins}:{secs}
          </span>
        </div>

        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left Column: Booking Summary & Promo Code (Mockup Panel 5) */}
          <Card className="space-y-5 rounded-3xl p-6 lg:col-span-5">
            <div className="flex items-center justify-between">
              <h1 className="font-display text-lg font-bold text-ink">
                Booking Summary
              </h1>
              <Badge variant="amber">{booking.show.format}</Badge>
            </div>

            <div className="flex gap-4">
              <img
                src={booking.show.movie.posterUrl}
                alt={booking.show.movie.title}
                className="h-24 w-16 shrink-0 rounded-xl border border-subtle object-cover shadow-sm"
              />
              <div className="min-w-0 space-y-1">
                <h2 className="font-display text-base font-bold text-ink">
                  {booking.show.movie.title}
                </h2>
                <p className="text-xs font-medium text-ink-secondary">
                  {formatShowDate(booking.show.startTime)} •{' '}
                  {formatShowTime(booking.show.startTime)}
                </p>
                <p className="text-xs text-ink-secondary">
                  {booking.show.screen.theatre.name}, {booking.show.screen.theatre.city} •{' '}
                  {booking.show.screen.name}
                </p>
              </div>
            </div>

            <div className="space-y-2 border-t border-subtle pt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-ink-secondary">Seats</span>
                <span className="font-bold text-ink">
                  {booking.seatSnapshot.map((s) => s.label).join(', ')}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {booking.seatSnapshot.map((s) => (
                  <Badge key={s.seatId} variant="amber">
                    {s.label} ({s.category}) — {formatINR(s.price)}
                  </Badge>
                ))}
              </div>
            </div>

            {/* RHF + Zod Coupon Form */}
            <div className="border-t border-subtle pt-4">
              <form
                onSubmit={handleSubmit(onApplyCoupon)}
                noValidate
                className="space-y-2.5"
              >
                <FormField
                  id="coupon-code"
                  label="Promo Code"
                  error={errors.code?.message}
                >
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Tag className="absolute left-3.5 top-3.5 h-4 w-4 text-ink-secondary" />
                      <Input
                        id="coupon-code"
                        aria-invalid={Boolean(errors.code)}
                        placeholder="WELCOME20"
                        className="pl-10 uppercase"
                        {...register('code')}
                      />
                    </div>
                    <Button
                      type="submit"
                      variant="secondary"
                      disabled={applyingCoupon}
                    >
                      {applyingCoupon ? 'Applying...' : 'Apply'}
                    </Button>
                  </div>
                </FormField>
                <div className="flex flex-wrap gap-2 pt-1">
                  {['WELCOME20', 'WEEKEND50', 'IMAX150'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setValue('code', c, { shouldValidate: true });
                        onApplyCoupon({ code: c });
                      }}
                      className="rounded-full border border-subtle bg-surface-elevated px-2.5 py-0.5 text-[11px] font-semibold text-brand hover:border-brand/60"
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </form>
            </div>

            {/* Totals Breakdown */}
            <div className="space-y-2.5 border-t border-subtle pt-4">
              <div className="flex justify-between text-sm text-ink-secondary">
                <span>Tickets ({booking.seatSnapshot.length})</span>
                <span className="font-medium text-ink">
                  {formatINR(booking.subtotalAmount)}
                </span>
              </div>
              <div className="flex justify-between text-sm text-ink-secondary">
                <span>Convenience Fee (10%)</span>
                <span className="font-medium text-ink">
                  {formatINR(booking.convenienceFee)}
                </span>
              </div>
              {booking.discountAmount > 0 && (
                <div className="flex justify-between text-sm text-semantic-success">
                  <span>Promo ({booking.coupon?.code})</span>
                  <span>-{formatINR(booking.discountAmount)}</span>
                </div>
              )}
              <div className="flex items-center justify-between border-t border-subtle pt-3 text-base font-bold text-ink">
                <span>Total Amount</span>
                <span className="font-display text-xl text-brand">
                  <AnimatedPrice paise={booking.totalAmount} />
                </span>
              </div>
            </div>
          </Card>

          {/* Right Column: Your Details + Payment Method Selector (Mockup Panels 5 & 6) */}
          <div className="space-y-6 lg:col-span-7">
            <Card className="space-y-4 rounded-3xl p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-ink">
                  Your Details
                </h2>
                <span className="font-mono text-xs font-semibold text-ink-secondary">
                  Ref: {booking.bookingCode}
                </span>
              </div>
              <div className="grid gap-3 rounded-2xl border border-subtle bg-surface-elevated/60 p-4 sm:grid-cols-2">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                    Full Name
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-ink">
                    {user?.name || 'Guest Movie Fan'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                    E-Ticket Email
                  </p>
                  <p className="mt-0.5 truncate text-sm font-semibold text-ink">
                    {user?.email || 'ticket@lumora.cinema'}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-2xl border border-brand/20 bg-brand/5 px-4 py-3 text-xs text-ink">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                <span>
                  Please review your showtime and seats before proceeding to payment. Your PDF pass will be issued instantly upon confirmation.
                </span>
              </div>
            </Card>

            <Card className="space-y-5 rounded-3xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-ink">
                  Payment Method
                </h2>
                <Badge variant={isTestMode ? 'amber' : 'emerald'}>
                  {isTestMode
                    ? 'Test Mode — No real money charged'
                    : 'Secured by Razorpay'}
                </Badge>
              </div>

              <div className="grid gap-5 md:grid-cols-12">
                {/* Payment Tabs */}
                <div className="space-y-2 md:col-span-5">
                  {[
                    {
                      id: 'upi' as const,
                      label: 'UPI / Instant QR',
                      sub: 'GPay, PhonePe, Paytm',
                      icon: Smartphone,
                    },
                    {
                      id: 'card' as const,
                      label: 'Credit / Debit Card',
                      sub: 'Visa, Mastercard, RuPay',
                      icon: CreditCard,
                    },
                    {
                      id: 'netbanking' as const,
                      label: 'Net Banking',
                      sub: 'All major Indian banks',
                      icon: Building2,
                    },
                    {
                      id: 'wallet' as const,
                      label: 'Wallets & Express',
                      sub: 'Amazon Pay, Paytm, PhonePe',
                      icon: Wallet,
                    },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = paymentTab === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPaymentTab(opt.id)}
                        className={`flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                          active
                            ? 'border-brand bg-brand/5 shadow-sm'
                            : 'border-subtle bg-surface hover:border-brand/40'
                        }`}
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                            active ? 'border-brand' : 'border-ink-muted'
                          }`}
                        >
                          {active && (
                            <span className="h-2 w-2 rounded-full bg-brand" />
                          )}
                        </span>
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            active ? 'text-brand' : 'text-ink-secondary'
                          }`}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink">
                            {opt.label}
                          </p>
                          <p className="text-[11px] text-ink-secondary">
                            {opt.sub}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Method Panel & Action */}
                <div className="flex flex-col justify-between rounded-2xl border border-subtle bg-surface-elevated/60 p-5 md:col-span-7">
                  {paymentTab === 'upi' && (
                    <div className="space-y-4">
                      <div>
                        <p className="text-sm font-bold text-ink">
                          Pay via UPI / Instant QR
                        </p>
                        <p className="mt-0.5 text-xs text-ink-secondary">
                          Choose a UPI app or enter your UPI ID
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        {(['GPay', 'PhonePe', 'Paytm'] as const).map((app) => {
                          const selected = upiApp === app;
                          return (
                            <button
                              key={app}
                              type="button"
                              onClick={() => setUpiApp(app)}
                              className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                                selected
                                  ? 'border-brand bg-brand/10 text-brand shadow-sm'
                                  : 'border-subtle bg-surface text-ink-secondary hover:border-brand/40'
                              }`}
                            >
                              {app}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-col items-center gap-3 rounded-2xl border border-subtle bg-white p-4 text-center shadow-sm sm:flex-row sm:text-left">
                        <div className="shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5">
                          <img
                            src="/images/upi-qr.png"
                            alt="UPI QR Code for mohamedshamir45@okicici"
                            className="h-28 w-28 object-contain"
                          />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <p className="text-xs font-bold text-slate-900">
                            Scan to pay via {upiApp} or any UPI app
                          </p>
                          <p className="text-[11px] font-medium text-slate-600">
                            Mohamed Shamir • Canara Bank 5574
                          </p>
                          <div className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1">
                            <span className="truncate font-mono text-[11px] font-semibold text-slate-800">
                              mohamedshamir45@okicici
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(
                                  'mohamedshamir45@okicici',
                                );
                                toast.success('UPI ID copied');
                              }}
                              aria-label="Copy UPI ID"
                              className="shrink-0 text-slate-500 hover:text-brand"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            {isTestMode
                              ? 'Then click Pay below to confirm booking'
                              : 'Complete payment and click Pay below'}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="upi-id"
                          className="block text-xs font-medium text-ink-secondary"
                        >
                          Or enter your UPI ID (optional)
                        </label>
                        <Input
                          id="upi-id"
                          type="text"
                          value={upiId}
                          onChange={(e) => setUpiId(e.target.value)}
                          placeholder="mohamedshamir45@okicici"
                          autoComplete="off"
                        />
                      </div>
                    </div>
                  )}

                  {paymentTab === 'card' && (
                    <div className="space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-ink">
                            Credit or Debit Card
                          </p>
                          <p className="mt-0.5 text-xs text-ink-secondary">
                            Visa, Mastercard, RuPay, Amex
                          </p>
                        </div>
                        {isTestMode && (
                          <button
                            type="button"
                            onClick={() => {
                              setCardNumber('4111 1111 1111 1111');
                              setCardExpiry('12/28');
                              setCardCvv('123');
                              setCardName(user?.name || 'CineVerse Guest');
                              setCardErrors({});
                            }}
                            className="rounded-lg border border-brand/30 bg-brand/5 px-2.5 py-1 text-[11px] font-semibold text-brand hover:bg-brand/10"
                          >
                            Use Test Card
                          </button>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label
                            htmlFor="card-number"
                            className="block text-xs font-medium text-ink-secondary"
                          >
                            Card Number
                          </label>
                          {detectCardBrand(cardNumber.replace(/\D/g, '')) && (
                            <span className="rounded bg-surface px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-brand border border-subtle">
                              {detectCardBrand(cardNumber.replace(/\D/g, ''))}
                            </span>
                          )}
                        </div>
                        <Input
                          id="card-number"
                          type="text"
                          inputMode="numeric"
                          maxLength={19}
                          value={cardNumber}
                          onChange={(e) => {
                            setCardNumber(formatCardNumber(e.target.value));
                            if (cardErrors.number) {
                              setCardErrors((prev) => ({
                                ...prev,
                                number: undefined,
                              }));
                            }
                          }}
                          placeholder="4111 1111 1111 1111"
                          autoComplete="cc-number"
                          aria-invalid={Boolean(cardErrors.number)}
                        />
                        {cardErrors.number && (
                          <p className="text-[11px] font-medium text-semantic-danger">
                            {cardErrors.number}
                          </p>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <label
                            htmlFor="card-expiry"
                            className="block text-xs font-medium text-ink-secondary"
                          >
                            Expiry (MM/YY)
                          </label>
                          <Input
                            id="card-expiry"
                            type="text"
                            inputMode="numeric"
                            maxLength={5}
                            value={cardExpiry}
                            onChange={(e) => {
                              setCardExpiry((prev) =>
                                formatCardExpiry(e.target.value, prev),
                              );
                              if (cardErrors.expiry) {
                                setCardErrors((prev) => ({
                                  ...prev,
                                  expiry: undefined,
                                }));
                              }
                            }}
                            placeholder="MM/YY"
                            autoComplete="cc-exp"
                            aria-invalid={Boolean(cardErrors.expiry)}
                          />
                          {cardErrors.expiry && (
                            <p className="text-[11px] font-medium text-semantic-danger">
                              {cardErrors.expiry}
                            </p>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <label
                            htmlFor="card-cvv"
                            className="block text-xs font-medium text-ink-secondary"
                          >
                            CVV
                          </label>
                          <Input
                            id="card-cvv"
                            type="password"
                            inputMode="numeric"
                            maxLength={
                              detectCardBrand(cardNumber.replace(/\D/g, '')) ===
                              'AMEX'
                                ? 4
                                : 3
                            }
                            value={cardCvv}
                            onChange={(e) => {
                              const maxLen =
                                detectCardBrand(
                                  cardNumber.replace(/\D/g, ''),
                                ) === 'AMEX'
                                  ? 4
                                  : 3;
                              setCardCvv(
                                e.target.value.replace(/\D/g, '').slice(0, maxLen),
                              );
                              if (cardErrors.cvv) {
                                setCardErrors((prev) => ({
                                  ...prev,
                                  cvv: undefined,
                                }));
                              }
                            }}
                            placeholder="•••"
                            autoComplete="cc-csc"
                            aria-invalid={Boolean(cardErrors.cvv)}
                          />
                          {cardErrors.cvv && (
                            <p className="text-[11px] font-medium text-semantic-danger">
                              {cardErrors.cvv}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="card-name"
                          className="block text-xs font-medium text-ink-secondary"
                        >
                          Name on Card
                        </label>
                        <Input
                          id="card-name"
                          type="text"
                          value={cardName}
                          onChange={(e) => {
                            setCardName(
                              e.target.value.replace(/[^a-zA-Z\s.-]/g, ''),
                            );
                            if (cardErrors.name) {
                              setCardErrors((prev) => ({
                                ...prev,
                                name: undefined,
                              }));
                            }
                          }}
                          placeholder="Cardholder name"
                          autoComplete="cc-name"
                          aria-invalid={Boolean(cardErrors.name)}
                        />
                        {cardErrors.name && (
                          <p className="text-[11px] font-medium text-semantic-danger">
                            {cardErrors.name}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {paymentTab === 'netbanking' && (
                    <div className="space-y-4">
                      <div>
                        <p className="text-sm font-bold text-ink">
                          Net Banking
                        </p>
                        <p className="mt-0.5 text-xs text-ink-secondary">
                          Select your bank to authorize payment
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {(
                          [
                            'HDFC Bank',
                            'ICICI Bank',
                            'SBI',
                            'Axis Bank',
                            'Kotak Mahindra',
                          ] as const
                        ).map((bank) => {
                          const selected = selectedBank === bank;
                          return (
                            <button
                              key={bank}
                              type="button"
                              onClick={() => setSelectedBank(bank)}
                              className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-all ${
                                selected
                                  ? 'border-brand bg-brand/10 text-brand shadow-sm'
                                  : 'border-subtle bg-surface text-ink-secondary hover:border-brand/40'
                              }`}
                            >
                              <span className="truncate">{bank}</span>
                              {selected && (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <p className="text-xs text-ink-secondary">
                        Selected bank:{' '}
                        <span className="font-semibold text-ink">
                          {selectedBank}
                        </span>
                      </p>
                    </div>
                  )}

                  {paymentTab === 'wallet' && (
                    <div className="space-y-4">
                      <div>
                        <p className="text-sm font-bold text-ink">
                          Wallets &amp; Express
                        </p>
                        <p className="mt-0.5 text-xs text-ink-secondary">
                          Choose a digital wallet for fast checkout
                        </p>
                      </div>

                      <div className="space-y-2">
                        {(
                          [
                            'Amazon Pay',
                            'Paytm Wallet',
                            'PhonePe Wallet',
                          ] as const
                        ).map((wallet) => {
                          const selected = selectedWallet === wallet;
                          return (
                            <button
                              key={wallet}
                              type="button"
                              onClick={() => setSelectedWallet(wallet)}
                              className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition-all ${
                                selected
                                  ? 'border-brand bg-brand/10 text-brand shadow-sm'
                                  : 'border-subtle bg-surface text-ink-secondary hover:border-brand/40'
                              }`}
                            >
                              <span>{wallet}</span>
                              {selected && (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <p className="text-xs text-ink-secondary">
                        Paying with{' '}
                        <span className="font-semibold text-ink">
                          {selectedWallet}
                        </span>
                      </p>
                    </div>
                  )}

                  <div className="mt-5 space-y-2.5 border-t border-subtle pt-4">
                    <Button
                      size="lg"
                      className="w-full gap-2"
                      disabled={paying}
                      onClick={() => handlePayment(true)}
                    >
                      <CreditCard className="h-4 w-4" />
                      {paying
                        ? 'Processing...'
                        : `Pay ${formatINR(booking.totalAmount)}`}
                      <ArrowRight className="h-4 w-4" />
                    </Button>

                    {isTestMode && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="w-full gap-1.5 text-xs"
                        disabled={paying}
                        onClick={() => handlePayment(false)}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Simulate Failed Payment (Dev)
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-subtle pt-4">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="gap-1.5 text-xs"
                  onClick={handleReleaseAndBack}
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Change Seats &amp; Release Lock
                </Button>
                <p className="flex items-center gap-1.5 text-xs text-ink-secondary">
                  <CheckCircle2 className="h-4 w-4 text-semantic-success" />
                  256-bit secured checkout
                </p>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </AuthGuard>
  );
}
