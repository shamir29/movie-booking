'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import { Check, Download, Ticket } from 'lucide-react';
import { SeatSnapshotItem } from '@lumora/shared';
import { api, API_BASE_URL } from '@/lib/api';
import { formatINR, formatShowDate, formatShowTime } from '@/lib/utils';
import { EASE_CINEMATIC, SPRING_SNAPPY } from '@/lib/motion';
import { AuthGuard } from '@/components/auth-guard';
import { Button } from '@/components/ui/button';
import { Badge, Card, Skeleton } from '@/components/ui/primitives';

interface ConfirmedBooking {
  id: string;
  bookingCode: string;
  status: string;
  totalAmount: number;
  seatSnapshot: SeatSnapshotItem[];
  qrImageDataUrl: string | null;
  show: {
    startTime: string;
    format: string;
    language: string;
    movie: { title: string; posterUrl: string };
    screen: { name: string; theatre: { name: string; city: string; address: string } };
  };
}

export default function BookingSuccessPage() {
  const { id } = useParams<{ id: string }>();

  const { data: booking, isLoading } = useQuery({
    queryKey: ['booking', id],
    queryFn: () => api.get<ConfirmedBooking>(`/bookings/${id}`),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchInterval: (query) =>
      query.state.data?.status === 'CONFIRMED' &&
      query.state.data?.qrImageDataUrl
        ? false
        : 1000,
  });

  useEffect(() => {
    if (!booking || booking.status !== 'CONFIRMED') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    confetti({
      particleCount: 70,
      spread: 68,
      origin: { y: 0.6 },
      colors: ['#2563EB', '#1D4ED8', '#10B981', '#60A5FA', '#F59E0B'],
    });
  }, [booking]);

  if (isLoading || !booking) {
    return (
      <AuthGuard>
        <div className="mx-auto max-w-2xl px-4 py-12">
          <Skeleton className="h-96 w-full" />
        </div>
      </AuthGuard>
    );
  }

  return (
    <AuthGuard>
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: EASE_CINEMATIC }}
          className="space-y-7"
        >
          {/* Confirmation Header (Mockup Panel 7) */}
          <div className="flex flex-col items-center text-center">
            <motion.div
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={SPRING_SNAPPY}
              className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg"
            >
              <Check className="h-8 w-8 stroke-[3]" aria-hidden="true" />
            </motion.div>
            <h1 className="mt-4 font-display text-3xl font-bold text-ink">
              Booking Confirmed!
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Your tickets have been booked successfully. Show your pass at entry.
            </p>
          </div>

          {/* Crisp Summary + QR Pass Card */}
          <Card className="overflow-hidden rounded-3xl p-6 shadow-card sm:p-8">
            <motion.div
              initial={{ y: -12, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.14, duration: 0.4, ease: EASE_CINEMATIC }}
              className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center"
            >
              <div className="flex gap-4">
                <img
                  src={booking.show.movie.posterUrl}
                  alt={booking.show.movie.title}
                  className="h-28 w-20 shrink-0 rounded-2xl border border-subtle object-cover shadow-sm"
                />
                <div className="space-y-1.5">
                  <Badge variant="emerald">Confirmed</Badge>
                  <h2 className="font-display text-xl font-bold text-ink sm:text-2xl">
                    {booking.show.movie.title}
                  </h2>
                  <p className="text-xs font-medium text-ink-secondary">
                    {formatShowDate(booking.show.startTime)} •{' '}
                    {formatShowTime(booking.show.startTime)}
                  </p>
                  <p className="text-xs text-ink-secondary">
                    {booking.show.screen.theatre.name},{' '}
                    {booking.show.screen.theatre.city} • {booking.show.screen.name}
                  </p>
                  <p className="text-xs text-ink">
                    <span className="text-ink-secondary">Seats: </span>
                    <span className="font-bold text-brand">
                      {booking.seatSnapshot.map((s) => s.label).join(', ')}
                    </span>
                    <span className="mx-2 text-ink-muted">•</span>
                    <span className="font-bold text-ink">
                      {formatINR(booking.totalAmount)}
                    </span>
                  </p>
                </div>
              </div>

              {/* Right QR & Download Block */}
              <div className="flex flex-col items-center gap-3 border-t border-dashed border-subtle pt-5 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
                <div className="text-center">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                    Booking ID
                  </p>
                  <p className="font-mono text-sm font-bold text-ink">
                    {booking.bookingCode}
                  </p>
                </div>
                {booking.qrImageDataUrl && (
                  <div className="rounded-2xl border border-subtle bg-white p-2.5 shadow-sm">
                    <img
                      src={booking.qrImageDataUrl}
                      alt="Ticket QR Code"
                      className="h-28 w-28"
                    />
                  </div>
                )}
                <a
                  href={`${API_BASE_URL}/bookings/${booking.id}/ticket.pdf`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Button variant="outline" size="sm" className="gap-1.5">
                    <Download className="h-3.5 w-3.5" />
                    Download Ticket
                  </Button>
                </a>
              </div>
            </motion.div>
          </Card>

          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/bookings">
              <Button size="lg" className="gap-2 sm:min-w-[200px]">
                <Ticket className="h-4 w-4" />
                View My Bookings
              </Button>
            </Link>
            <Link href="/">
              <Button variant="outline" size="lg" className="sm:min-w-[180px]">
                Back to Home
              </Button>
            </Link>
          </div>
        </motion.div>
      </div>
    </AuthGuard>
  );
}
