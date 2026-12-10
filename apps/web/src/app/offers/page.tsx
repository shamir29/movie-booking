'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Check, Copy, Gift, Tag, Ticket } from 'lucide-react';
import { toast } from 'sonner';
import { CouponDiscountType } from '@lumora/shared';
import { api } from '@/lib/api';
import { formatINR } from '@/lib/utils';
import { Badge, Card, Skeleton } from '@/components/ui/primitives';
import { Button } from '@/components/ui/button';

interface ActiveCoupon {
  id: string;
  code: string;
  description: string;
  discountType: CouponDiscountType;
  discountValue: number;
  maxDiscount: number | null;
  minOrderAmount: number;
  validUntil: string;
}

export default function OffersPage() {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const { data: coupons, isLoading, isError, refetch } = useQuery({
    queryKey: ['active-coupons'],
    queryFn: ({ signal }) => api.get<ActiveCoupon[]>('/coupons/active', signal),
  });

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      toast.success(`Promo code ${code} copied! Apply it at checkout.`);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      toast.info(`Use promo code ${code} at checkout`);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 pb-20 sm:px-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand">
            <Gift className="h-3.5 w-3.5" />
            Ticket Deals &amp; Cashback
          </span>
          <h1 className="mt-1 font-display text-3xl font-bold text-ink">
            Offers &amp; Promo Codes
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Copy an active promo code and apply it during checkout for instant savings on movie tickets.
          </p>
        </div>
        <Link href="/">
          <Button className="gap-2">
            <Ticket className="h-4 w-4" />
            Book Movies Now
          </Button>
        </Link>
      </div>

      {isLoading ? (
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : isError ? (
        <Card className="mt-8 p-10 text-center">
          <p className="text-sm text-ink-secondary">Unable to load active offers.</p>
          <Button size="sm" variant="outline" onClick={() => void refetch()} className="mt-3">
            Retry
          </Button>
        </Card>
      ) : !coupons || coupons.length === 0 ? (
        <Card className="mt-8 p-12 text-center">
          <Tag className="mx-auto h-10 w-10 text-brand" />
          <h2 className="mt-3 text-lg font-bold text-ink">No active offers today</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Check back soon for weekend blockbuster promos and bank cashback deals.
          </p>
        </Card>
      ) : (
        <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {coupons.map((c) => {
            const copied = copiedCode === c.code;
            const discountLabel =
              c.discountType === CouponDiscountType.PERCENTAGE
                ? `${c.discountValue}% OFF${c.maxDiscount ? ` (up to ${formatINR(c.maxDiscount)})` : ''}`
                : `${formatINR(c.discountValue)} FLAT OFF`;

            return (
              <Card
                key={c.id}
                className="flex flex-col justify-between rounded-3xl border border-brand/25 p-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="amber">{discountLabel}</Badge>
                    <span className="text-[11px] text-ink-secondary">
                      Valid till {new Date(c.validUntil).toLocaleDateString('en-IN')}
                    </span>
                  </div>
                  <h2 className="mt-4 font-display text-lg font-bold text-ink">
                    {c.description}
                  </h2>
                  <p className="mt-1 text-xs text-ink-secondary">
                    {c.minOrderAmount > 0
                      ? `Minimum ticket subtotal: ${formatINR(c.minOrderAmount)}`
                      : 'No minimum order required'}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-dashed border-brand/40 bg-brand/5 px-4 py-2.5">
                  <span className="font-mono text-sm font-bold tracking-wider text-brand">
                    {c.code}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant={copied ? 'secondary' : 'primary'}
                    onClick={() => void handleCopy(c.code)}
                    className="gap-1.5"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}