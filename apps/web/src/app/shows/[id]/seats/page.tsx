'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, ChevronRight, Crown, Film, Lock, X } from 'lucide-react';
import { toast } from 'sonner';
import { SeatCategory, SeatMapItem } from '@lumora/shared';
import { api, ApiError, WS_BASE_URL } from '@/lib/api';
import { formatINR, formatShowDate, formatShowTime } from '@/lib/utils';
import { SPRING_SNAPPY } from '@/lib/motion';
import { useAppStore } from '@/store/useAppStore';
import { AuthGuard } from '@/components/auth-guard';
import { Button } from '@/components/ui/button';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { AnimatedPrice } from '@/components/ui/animated-number';
import { AiBadge } from '@/components/ai/ai-badge';

interface ShowDetails {
  id: string;
  startTime: string;
  format: string;
  language: string;
  priceRegular: number;
  pricePremium: number;
  priceRecliner: number;
  movie: {
    id: string;
    title: string;
    slug: string;
    certification: string;
    posterUrl?: string;
  };
  screen: {
    name: string;
    theatre: { name: string; city: string };
  };
}

interface SeatMapResponse {
  showId: string;
  seats: SeatMapItem[];
}

const SeatButton = React.memo(function SeatButton({
  seat,
  isSelected,
  hasRipple,
  currentUserId,
  onToggle,
}: {
  seat: SeatMapItem;
  isSelected: boolean;
  hasRipple: boolean;
  currentUserId?: string;
  onToggle: (seat: SeatMapItem) => void;
}) {
  const isBooked = seat.status === 'BOOKED' || seat.status === 'UNAVAILABLE';
  const isLockedByOther =
    seat.status === 'LOCKED' && seat.lockedByUserId !== currentUserId;
  const disabled = isBooked || isLockedByOther;

  let style =
    'bg-elevated border-subtle text-ink-secondary hover:border-brand';
  if (isBooked) {
    style =
      'bg-canvas border-subtle/50 text-ink-secondary/40 cursor-not-allowed opacity-50';
  } else if (isLockedByOther) {
    style =
      'bg-violet/15 border-dashed border-violet/60 text-violet-ink cursor-not-allowed';
  } else if (isSelected) {
    style =
      'bg-gold-gradient border-brand-light text-brand-foreground shadow-glow';
  } else if (seat.category === SeatCategory.RECLINER) {
    style =
      'bg-brand/15 border-2 border-brand/60 text-brand hover:bg-brand/25';
  } else if (seat.category === SeatCategory.PREMIUM) {
    style =
      'bg-violet/15 border-2 border-violet/50 text-violet-ink hover:bg-violet/25';
  }

  return (
    <motion.button
      type="button"
      disabled={disabled}
      whileTap={disabled ? undefined : { scale: 0.9 }}
      animate={isSelected ? { scale: 1.05 } : { scale: 1 }}
      transition={SPRING_SNAPPY}
      onClick={() => onToggle(seat)}
      aria-label={`Seat ${seat.label}, ${seat.category}, ${formatINR(seat.price)}, ${isSelected ? 'selected' : seat.status.toLowerCase()}`}
      title={`${seat.label} • ${seat.category} • ${formatINR(seat.price)}`}
      className={`relative flex h-8 w-8 items-center justify-center rounded-lg border text-[11px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:h-9 sm:w-9 ${style}`}
    >
      {hasRipple && (
        <motion.span
          aria-hidden="true"
          initial={{ scale: 0.8, opacity: 0.8 }}
          animate={{ scale: 1.9, opacity: 0 }}
          transition={{ duration: 0.65 }}
          className="pointer-events-none absolute inset-0 rounded-lg border-2 border-violet"
        />
      )}
      {isBooked ? (
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      ) : isLockedByOther ? (
        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
      ) : isSelected ? (
        <Check className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <span>{seat.number}</span>
      )}
      {seat.category === SeatCategory.RECLINER && !disabled && !isSelected && (
        <Crown
          className="absolute -right-1 -top-1 h-2.5 w-2.5 text-brand"
          aria-hidden="true"
        />
      )}
    </motion.button>
  );
});

export default function SeatSelectionPage() {
  const { id: showId } = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAppStore();

  const storageKey = `lumora_seats_${showId}`;
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [rippleSeatIds, setRippleSeatIds] = useState<Set<string>>(new Set());
  const [locking, setLocking] = useState(false);
  const [bestCount, setBestCount] = useState(2);
  const [suggesting, setSuggesting] = useState(false);
  const [socketState, setSocketState] = useState<
    'idle' | 'connected' | 'reconnecting' | 'disconnected'
  >('idle');
  const socketRef = useRef<ReturnType<typeof io> | null>(null);

  // Restore saved seat selection across refresh
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as string[];
        if (Array.isArray(parsed)) setSelectedIds(parsed);
      }
    } catch {
      // ignore
    }
  }, [storageKey]);

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(selectedIds));
    } catch {
      // ignore
    }
  }, [storageKey, selectedIds]);

  const { data: show } = useQuery({
    queryKey: ['show', showId],
    queryFn: ({ signal }) => api.get<ShowDetails>(`/shows/${showId}`, signal),
  });

  const {
    data: seatMap,
    isLoading,
    isError: isSeatMapError,
    refetch: refetchSeatMap,
  } = useQuery({
    queryKey: ['seat-map', showId],
    queryFn: ({ signal }) =>
      api.get<SeatMapResponse>(`/seats/show/${showId}`, signal),
  });

  // Remove any restored seats that became unavailable
  useEffect(() => {
    if (!seatMap?.seats) return;
    const availIds = new Set(
      seatMap.seats
        .filter(
          (s) =>
            s.status === 'AVAILABLE' ||
            (s.status === 'LOCKED' && s.lockedByUserId === user?.id),
        )
        .map((s) => s.id),
    );
    setSelectedIds((prev) => prev.filter((id) => availIds.has(id)));
  }, [seatMap?.seats, user?.id]);

  useEffect(() => {
    if (!user) return;
    setSocketState('reconnecting');
    const socket = io(WS_BASE_URL, {
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 500,
      reconnectionDelayMax: 8000,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketState('connected');
      socket.emit('join:show', { showId });
      queryClient.invalidateQueries({ queryKey: ['seat-map', showId] });
    });

    socket.on('disconnect', () => {
      setSocketState('reconnecting');
    });

    socket.io.on('reconnect_attempt', () => {
      setSocketState('reconnecting');
    });

    socket.on('connect_error', () => {
      setSocketState('reconnecting');
    });

    socket.on(
      'seats:updated',
      (payload: {
        showId: string;
        seatIds: string[];
        status: SeatMapItem['status'];
        lockedByUserId?: string;
      }) => {
        if (payload.showId !== showId) return;
        queryClient.setQueryData<SeatMapResponse>(
          ['seat-map', showId],
          (old) => {
            if (!old) return old;
            const target = new Set(payload.seatIds);
            return {
              ...old,
              seats: old.seats.map((s) =>
                target.has(s.id)
                  ? {
                      ...s,
                      status: payload.status,
                      lockedByUserId: payload.lockedByUserId,
                    }
                  : s,
              ),
            };
          },
        );
        if (
          payload.status === 'LOCKED' &&
          payload.lockedByUserId !== user?.id
        ) {
          setRippleSeatIds(new Set(payload.seatIds));
          setTimeout(() => setRippleSeatIds(new Set()), 700);
        }
        if (payload.status !== 'AVAILABLE') {
          setSelectedIds((prev) =>
            prev.filter((id) => !payload.seatIds.includes(id)),
          );
        }
      },
    );

    return () => {
      socket.emit('leave:show', { showId });
      socket.disconnect();
    };
  }, [showId, user, queryClient]);

  const rowsGrouped = useMemo(() => {
    const groups = new Map<string, SeatMapItem[]>();
    for (const seat of seatMap?.seats || []) {
      const list = groups.get(seat.row) || [];
      list.push(seat);
      groups.set(seat.row, list);
    }
    return Array.from(groups.entries());
  }, [seatMap]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedSeats = useMemo(
    () => (seatMap?.seats || []).filter((s) => selectedSet.has(s.id)),
    [seatMap, selectedSet],
  );
  const subtotal = selectedSeats.reduce((sum, s) => sum + s.price, 0);

  const toggleSeat = useCallback(
    (seat: SeatMapItem) => {
      const blocked =
        seat.status === 'BOOKED' ||
        seat.status === 'UNAVAILABLE' ||
        (seat.status === 'LOCKED' && seat.lockedByUserId !== user?.id);
      if (blocked) return;

      setSelectedIds((prev) => {
        if (prev.includes(seat.id)) return prev.filter((id) => id !== seat.id);
        if (prev.length >= 10) {
          toast.warning('Maximum 10 seats per screening');
          return prev;
        }
        return [...prev, seat.id];
      });
    },
    [user?.id],
  );

  const handleBestAvailable = async () => {
    setSuggesting(true);
    try {
      const res = await api.get<{ seats: SeatMapItem[]; reason: string }>(
        `/ai/shows/${showId}/best-seats?count=${bestCount}`,
      );
      if (res.seats.length === 0) {
        toast.error('Not enough contiguous seats left');
        return;
      }
      setSelectedIds(res.seats.map((s) => s.id));
      toast.success(res.reason);
    } catch {
      toast.error('Could not compute best seats');
    } finally {
      setSuggesting(false);
    }
  };

  const handleLockAndContinue = async () => {
    if (!user) {
      toast.info('Sign in to reserve your seats');
      router.push('/login');
      return;
    }
    if (selectedIds.length === 0 || locking) return;

    setLocking(true);
    try {
      const idempotencyKey = `lock_${showId}_${user.id}_${Date.now()}`;
      const booking = await api.post<{ id: string }>(
        '/bookings/lock',
        { showId, seatIds: selectedIds },
        { 'x-idempotency-key': idempotencyKey },
      );
      socketRef.current?.emit('seats:hold', {
        showId,
        seatIds: selectedIds,
      });
      socketRef.current?.emit('checkout:entered');
      sessionStorage.removeItem(storageKey);
      toast.success('Seats locked for 5 minutes!');
      router.push(`/checkout/${booking.id}`);
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : 'Failed to lock seats',
      );
      queryClient.invalidateQueries({ queryKey: ['seat-map', showId] });
    } finally {
      setLocking(false);
    }
  };

  return (
    <AuthGuard>
      <div className="mx-auto max-w-7xl px-4 py-6 pb-20 sm:px-6">
      {/* Breadcrumb (Mockup Panel 4) */}
      <nav
        aria-label="Breadcrumb"
        className="mb-5 flex flex-wrap items-center gap-1.5 text-xs font-medium text-ink-secondary sm:text-sm"
      >
        <Link href="/" className="hover:text-brand">
          Home
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-ink-muted" />
        {show ? (
          <Link href={`/movies/${show.movie.slug}`} className="hover:text-brand">
            {show.movie.title}
          </Link>
        ) : (
          <span>Movie</span>
        )}
        <ChevronRight className="h-3.5 w-3.5 text-ink-muted" />
        <span className="font-semibold text-ink">Select Seats</span>
      </nav>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left Sidebar: Movie Info, Smart Pick & Price Summary (Mockup Panel 4) */}
        <aside className="rounded-3xl border border-subtle bg-surface p-5 shadow-card sm:p-6 lg:col-span-4">
          {show ? (
            <div className="space-y-5">
              <div className="flex gap-4">
                {show.movie.posterUrl ? (
                  <img
                    src={show.movie.posterUrl}
                    alt={show.movie.title}
                    className="h-24 w-16 shrink-0 rounded-xl object-cover shadow-sm"
                  />
                ) : (
                  <div className="flex h-24 w-16 shrink-0 items-center justify-center rounded-xl border border-subtle bg-surface-elevated text-brand">
                    <Film className="h-6 w-6" />
                  </div>
                )}
                <div className="min-w-0 space-y-1">
                  <h1 className="font-display text-lg font-bold leading-snug text-ink">
                    {show.movie.title}
                  </h1>
                  <p className="text-xs font-medium text-ink-secondary">
                    {formatShowDate(show.startTime)} • {formatShowTime(show.startTime)}
                  </p>
                  <p className="text-xs text-ink-secondary">
                    {show.screen.theatre.name}, {show.screen.theatre.city}
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <Badge variant="amber">{show.format}</Badge>
                    <Badge>{show.screen.name}</Badge>
                  </div>
                </div>
              </div>

              {/* Smart Pick Controls */}
              <div className="rounded-2xl border border-subtle bg-surface-elevated/80 p-3.5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <AiBadge label="Smart Pick" />
                  <span className="text-[11px] font-medium text-semantic-success">
                    Live theatre sync
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Seat count for best available"
                    value={bestCount}
                    onChange={(e) => setBestCount(Number(e.target.value))}
                    className="h-9 flex-1 rounded-xl border border-subtle bg-surface px-2.5 text-xs font-semibold text-ink focus:border-brand focus:outline-none"
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n} className="bg-surface">
                        {n} {n === 1 ? 'Seat' : 'Seats'}
                      </option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={suggesting}
                    onClick={handleBestAvailable}
                  >
                    Best Available
                  </Button>
                </div>
              </div>

              {/* Price Summary */}
              <div className="space-y-3 border-t border-subtle pt-4">
                <h2 className="text-sm font-bold text-ink">Price Summary</h2>
                {selectedSeats.length > 0 ? (
                  <>
                    <div className="flex items-start justify-between gap-3 text-sm">
                      <div>
                        <p className="font-medium text-ink">
                          Tickets ({selectedSeats.length})
                        </p>
                        <p className="text-xs text-ink-secondary">
                          {selectedSeats.map((s) => s.label).join(', ')}
                        </p>
                      </div>
                      <span className="font-semibold text-ink">
                        {formatINR(subtotal)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-ink-secondary">
                      <span>Platform &amp; Taxes</span>
                      <span>Calculated at checkout</span>
                    </div>
                    <div className="flex items-center justify-between border-t border-subtle pt-3">
                      <span className="text-sm font-bold text-ink">Subtotal</span>
                      <span className="font-display text-lg font-bold text-brand">
                        <AnimatedPrice paise={subtotal} />
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="text-xs leading-relaxed text-ink-secondary">
                    Tap available seats on the auditorium map or click Best Available to pick optimal seats together.
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => router.back()}
                className="inline-flex items-center gap-1.5 pt-1 text-xs font-semibold text-ink-secondary hover:text-ink"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Showtimes
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          )}
        </aside>

        {/* Right Column: Legend + Curved Screen + Seat Map + Continue CTA */}
        <section className="rounded-3xl border border-subtle bg-surface p-5 shadow-card sm:p-8 lg:col-span-8">
          {user && socketState === 'reconnecting' && (
            <div
              role="status"
              aria-live="polite"
              className="mb-4 flex items-center justify-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-ink"
            >
              Reconnecting to live hall sync... Seat snapshot will refresh automatically.
            </div>
          )}

          {/* Color-blind-safe Legend */}
          <div className="mb-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2.5 text-xs font-medium text-ink-secondary">
            <span className="flex items-center gap-1.5">
              <span className="relative flex h-4 w-4 items-center justify-center rounded border-2 border-brand/60 bg-brand/15">
                <Crown className="h-2.5 w-2.5 text-brand" />
              </span>
              Recliner ({show ? formatINR(show.priceRecliner) : ''})
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-4 w-4 rounded border-2 border-violet/50 bg-violet/15" />
              Premium ({show ? formatINR(show.pricePremium) : ''})
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-4 w-4 rounded border border-subtle bg-elevated" />
              Regular ({show ? formatINR(show.priceRegular) : ''})
            </span>
            <span className="flex items-center gap-1.5">
              <span className="flex h-4 w-4 items-center justify-center rounded bg-gold-gradient text-brand-foreground">
                <Check className="h-2.5 w-2.5" />
              </span>
              Selected
            </span>
            <span className="flex items-center gap-1.5">
              <span className="flex h-4 w-4 items-center justify-center rounded border border-dashed border-violet/60 bg-violet/15 text-violet-ink">
                <Lock className="h-2.5 w-2.5" />
              </span>
              Held
            </span>
            <span className="flex items-center gap-1.5">
              <span className="flex h-4 w-4 items-center justify-center rounded border border-subtle/50 bg-canvas text-ink-secondary/50">
                <X className="h-2.5 w-2.5" />
              </span>
              Sold
            </span>
          </div>

          {/* Curved Screen Arc (Mockup Panel 4) */}
          <div className="relative mb-9 flex flex-col items-center">
            <svg
              viewBox="0 0 360 28"
              className="w-full max-w-md text-brand/70"
              aria-hidden="true"
            >
              <path
                d="M12 22 Q180 4 348 22"
                fill="none"
                stroke="currentColor"
                strokeWidth="4"
                strokeLinecap="round"
              />
            </svg>
            <span className="mt-1 text-[11px] font-semibold uppercase tracking-[0.28em] text-ink-secondary">
              Screen
            </span>
          </div>

          {isLoading ? (
            <Skeleton className="h-96 w-full" />
          ) : isSeatMapError ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <p className="text-sm font-semibold text-ink">
                Unable to load the hall seat map right now.
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void refetchSeatMap()}
                className="mt-3"
              >
                Retry
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto pb-4">
              <div className="mx-auto flex min-w-[520px] max-w-2xl flex-col gap-2.5">
                {rowsGrouped.map(([rowLabel, seats]) => (
                  <div key={rowLabel} className="flex items-center justify-center gap-2">
                    <span className="w-6 text-center text-xs font-bold text-ink-secondary">
                      {rowLabel}
                    </span>
                    <div className="flex gap-1.5 sm:gap-2">
                      {seats.map((seat, idx) => (
                        <React.Fragment key={seat.id}>
                          {idx === 5 && <div className="w-5" />}
                          <SeatButton
                            seat={seat}
                            isSelected={selectedSet.has(seat.id)}
                            hasRipple={rippleSeatIds.has(seat.id)}
                            currentUserId={user?.id}
                            onToggle={toggleSeat}
                          />
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Bottom Continue Bar */}
          <div className="mt-8 flex flex-col justify-between gap-4 border-t border-subtle pt-5 sm:flex-row sm:items-center">
            <div className="text-sm">
              {selectedSeats.length > 0 ? (
                <p className="font-semibold text-ink">
                  {selectedSeats.length}{' '}
                  {selectedSeats.length === 1 ? 'seat' : 'seats'} selected:{' '}
                  <span className="text-brand">
                    {selectedSeats.map((s) => s.label).join(', ')}
                  </span>
                </p>
              ) : (
                <p className="text-ink-secondary">
                  Select at least 1 seat to proceed to checkout
                </p>
              )}
            </div>
            <Button
              size="lg"
              disabled={selectedIds.length === 0 || locking}
              onClick={handleLockAndContinue}
              className="gap-2 sm:min-w-[210px]"
            >
              <Lock className="h-4 w-4" />
              {locking ? 'Locking Seats...' : 'Continue to Pay'}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </section>
      </div>
      </div>
    </AuthGuard>
  );
}
