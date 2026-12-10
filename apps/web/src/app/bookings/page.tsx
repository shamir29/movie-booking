'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Bell,
  Download,
  Heart,
  LogOut,
  Ticket,
  User,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { BookingStatus, SeatSnapshotItem } from '@lumora/shared';
import { api, API_BASE_URL, ApiError } from '@/lib/api';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatShowDate, formatShowTime } from '@/lib/utils';
import { AuthGuard } from '@/components/auth-guard';
import { Button } from '@/components/ui/button';
import { Badge, Card, Skeleton } from '@/components/ui/primitives';

interface BookingRow {
  id: string;
  bookingCode: string;
  status: BookingStatus;
  totalAmount: number;
  refundAmount: number;
  seatSnapshot: SeatSnapshotItem[];
  show: {
    startTime: string;
    format: string;
    movie: { title: string; slug: string; posterUrl: string };
    screen: { name: string; theatre: { name: string; city: string } };
  };
}

export default function MyBookingsPage() {
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const queryClient = useQueryClient();
  const router = useRouter();
  const { user, setUser } = useAppStore();

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout', {});
    } catch {
      // Ignore network errors during logout
    }
    setUser(null);
    queryClient.clear();
    router.push('/');
  };

  const { data: bookings, isLoading } = useQuery({
    queryKey: ['my-bookings'],
    queryFn: () => api.get<BookingRow[]>('/bookings/my'),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => api.post(`/bookings/${id}/cancel`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
      toast.success('Booking cancelled & refund initiated');
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Unable to cancel booking',
      );
    },
  });

  const now = new Date();
  const filtered = (bookings || []).filter((b) => {
    const showDate = new Date(b.show.startTime);
    return tab === 'upcoming'
      ? showDate >= now && b.status !== BookingStatus.EXPIRED
      : showDate < now ||
          b.status === BookingStatus.CANCELLED ||
          b.status === BookingStatus.EXPIRED;
  });

  const statusBadge = (status: BookingStatus) => {
    switch (status) {
      case BookingStatus.CONFIRMED:
        return <Badge variant="emerald">CONFIRMED</Badge>;
      case BookingStatus.PENDING:
        return <Badge variant="amber">PENDING</Badge>;
      case BookingStatus.CANCELLED:
        return <Badge variant="rose">CANCELLED</Badge>;
      default:
        return <Badge variant="slate">EXPIRED</Badge>;
    }
  };

  return (
    <AuthGuard>
      <div className="mx-auto max-w-7xl px-4 py-8 pb-20 sm:px-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left Account Sidebar (Mockup Panel 8) */}
          <aside className="rounded-3xl border border-subtle bg-surface p-5 shadow-card lg:col-span-3">
            <div className="flex flex-col items-center border-b border-subtle pb-5 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand/10 font-display text-2xl font-bold text-brand">
                {user?.name?.charAt(0)?.toUpperCase() || 'L'}
              </div>
              <p className="mt-3 font-display text-base font-bold text-ink">
                {user?.name || 'Movie Lover'}
              </p>
              <p className="mt-0.5 max-w-full truncate text-xs text-ink-secondary">
                {user?.email || ''}
              </p>
            </div>

            <nav aria-label="Account sections" className="mt-4 space-y-1">
              <Link
                href="/bookings"
                className="flex items-center gap-3 rounded-xl bg-brand/10 px-3.5 py-2.5 text-sm font-semibold text-brand"
              >
                <Ticket className="h-4 w-4" />
                My Bookings
              </Link>
              <Link
                href="/profile"
                className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-ink-secondary transition-colors hover:bg-surface-elevated hover:text-ink"
              >
                <User className="h-4 w-4" />
                Profile
              </Link>
              <Link
                href="/profile"
                className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-ink-secondary transition-colors hover:bg-surface-elevated hover:text-ink"
              >
                <Heart className="h-4 w-4" />
                Wishlist
              </Link>
              <button
                type="button"
                onClick={() => toast.info('All screening notifications are up to date')}
                className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-ink-secondary transition-colors hover:bg-surface-elevated hover:text-ink"
              >
                <Bell className="h-4 w-4" />
                Notifications
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-rose-ink transition-colors hover:bg-semantic-danger/10"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </nav>
          </aside>

          {/* Right Bookings List */}
          <div className="space-y-6 lg:col-span-9">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
                  My Bookings
                </h1>
                <p className="text-sm text-ink-secondary">
                  Manage your bookings, download tickets, or cancel (&gt;2h before show)
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-subtle bg-surface p-1 shadow-sm">
                {(['upcoming', 'past'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTab(t)}
                    className={`rounded-lg px-4 py-1.5 text-sm font-semibold capitalize transition-colors ${
                      tab === t
                        ? 'bg-gold-gradient text-brand-foreground'
                        : 'text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {isLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-36 w-full" />
                <Skeleton className="h-36 w-full" />
              </div>
            ) : filtered.length === 0 ? (
              <Card className="rounded-3xl p-12 text-center">
                <Ticket className="mx-auto h-10 w-10 text-brand" />
                <h2 className="mt-3 text-lg font-semibold text-ink">
                  No {tab} bookings yet
                </h2>
                <p className="mt-1 text-sm text-ink-secondary">
                  Explore what’s screening and reserve your favorite seats.
                </p>
                <Link href="/" className="mt-4 inline-block">
                  <Button size="sm">Browse Movies</Button>
                </Link>
              </Card>
            ) : (
              <div className="space-y-4">
                {filtered.map((b) => (
                  <Card
                    key={b.id}
                    className="relative overflow-hidden rounded-3xl p-5 shadow-card"
                  >
                    <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
                      <div className="flex gap-4">
                        <img
                          src={b.show.movie.posterUrl}
                          alt={b.show.movie.title}
                          className="h-24 w-16 shrink-0 rounded-xl border border-subtle object-cover shadow-sm"
                        />
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-ink-secondary">
                              {b.bookingCode}
                            </span>
                            <span className="text-ink-muted">•</span>
                            <span className="text-xs font-semibold text-ink">
                              {formatINR(b.totalAmount)}
                            </span>
                          </div>
                          <h2 className="font-display text-lg font-bold text-ink">
                            {b.show.movie.title}
                          </h2>
                          <p className="text-xs text-ink-secondary">
                            {b.show.screen.theatre.name}, {b.show.screen.theatre.city} •{' '}
                            {b.show.screen.name}
                          </p>
                          <p className="text-xs text-ink-secondary">
                            {formatShowDate(b.show.startTime)} •{' '}
                            {formatShowTime(b.show.startTime)} • Seats:{' '}
                            <span className="font-semibold text-ink">
                              {b.seatSnapshot.map((s) => s.label).join(', ')}
                            </span>
                          </p>
                          {b.refundAmount > 0 && (
                            <p className="text-xs text-semantic-success">
                              Refunded: {formatINR(b.refundAmount)}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col items-start gap-2.5 border-t border-subtle pt-4 md:items-end md:border-l md:border-t-0 md:pl-5 md:pt-0">
                        {statusBadge(b.status)}
                        <div className="flex flex-wrap items-center gap-2">
                          {b.status === BookingStatus.CONFIRMED && (
                            <>
                              <Link href={`/bookings/${b.id}/success`}>
                                <Button size="sm" variant="secondary" className="gap-1.5">
                                  View Details
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </Button>
                              </Link>
                              <a
                                href={`${API_BASE_URL}/bookings/${b.id}/ticket.pdf`}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <Button size="sm" variant="outline" className="gap-1.5">
                                  <Download className="h-3.5 w-3.5" />
                                  PDF
                                </Button>
                              </a>
                              <Button
                                size="sm"
                                variant="danger"
                                className="gap-1.5"
                                disabled={cancelMutation.isPending}
                                onClick={() => cancelMutation.mutate(b.id)}
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Cancel Booking
                              </Button>
                            </>
                          )}
                          {b.status === BookingStatus.PENDING && (
                            <Link href={`/checkout/${b.id}`}>
                              <Button size="sm">Complete Payment</Button>
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AuthGuard>
  );
}
