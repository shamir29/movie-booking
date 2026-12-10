'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useParams, usePathname, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ArrowRight,
  Calendar,
  Clock,
  Film,
  Globe,
  Heart,
  MapPin,
  Play,
  Star,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatShowTime, toLocalDateIso } from '@/lib/utils';
import { Badge, Card, Skeleton } from '@/components/ui/primitives';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { CinematicImage } from '@/components/ui/cinematic-image';
import { AiBadge, AiFeedbackButtons } from '@/components/ai/ai-badge';

const TrailerModal = dynamic(
  () => import('@/components/movies/trailer-modal'),
  { ssr: false },
);

const reviewFormSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z
    .string()
    .trim()
    .min(5, 'Share at least 5 characters')
    .max(1000, 'Maximum 1000 characters'),
});

type ReviewFormValues = z.infer<typeof reviewFormSchema>;

interface MovieDetails {
  id: string;
  title: string;
  slug: string;
  synopsis: string;
  durationMins: number;
  language: string;
  formats: string[];
  certification: string;
  releaseDate: string;
  posterUrl: string;
  backdropUrl?: string;
  trailerUrl?: string;
  ratingAvg: number;
  ratingCount: number;
  cast: { name: string; role: string; avatarUrl?: string }[];
  genres: { id: string; name: string }[];
  reviews: {
    id: string;
    rating: number;
    comment: string;
    isVerifiedBooking: boolean;
    createdAt: string;
    user: { id: string; name: string };
  }[];
}

interface TheatreShowGroup {
  theatre: { id: string; name: string; city: string; address: string };
  shows: {
    id: string;
    startTime: string;
    format: string;
    language: string;
    screenName: string;
    totalSeats: number;
    bookedSeats: number;
    priceRegular: number;
  }[];
}

interface ReviewSummary {
  traceId: string;
  sentiment: 'Positive' | 'Mixed' | 'Negative';
  summary: string;
  pros: string[];
  cons: string[];
}

export default function MovieDetailsPage() {
  const { slug } = useParams<{ slug: string }>();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { city, user } = useAppStore();
  const queryClient = useQueryClient();

  const dates = useMemo(() => {
    return Array.from({ length: 7 }).map((_, i) => {
      const d = new Date();
      d.setDate(d.getDate() + i);
      return {
        iso: toLocalDateIso(d),
        day: d.toLocaleDateString('en-IN', { weekday: 'short' }),
        num: d.getDate(),
        month: d.toLocaleDateString('en-IN', { month: 'short' }),
      };
    });
  }, []);

  const [selectedDate, setSelectedDate] = useState(
    searchParams.get('date') || dates[0].iso,
  );
  const [formatFilter, setFormatFilter] = useState<string>('ALL');
  const [timeWindow, setTimeWindow] = useState<
    'ALL' | 'MORNING' | 'AFTERNOON' | 'EVENING' | 'NIGHT'
  >('ALL');
  const [showTrailer, setShowTrailer] = useState(false);
  const [ambilightRgb, setAmbilightRgb] = useState('232, 194, 122');

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset: resetReviewForm,
    formState: { errors, isSubmitting },
  } = useForm<ReviewFormValues>({
    resolver: zodResolver(reviewFormSchema),
    defaultValues: { rating: 5, comment: '' },
  });
  const currentRating = watch('rating');

  const { data: movie, isLoading } = useQuery({
    queryKey: ['movie', slug],
    queryFn: () => api.get<MovieDetails>(`/movies/${slug}`),
  });

  // Extract dominant color for Ambilight glow with safe CORS fallback
  useEffect(() => {
    if (!movie?.posterUrl) return;
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.src = movie.posterUrl;
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 8;
        canvas.height = 8;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 8, 8);
        const data = ctx.getImageData(0, 0, 8, 8).data;
        let r = 0;
        let g = 0;
        let b = 0;
        const count = data.length / 4;
        for (let i = 0; i < data.length; i += 4) {
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
        }
        setAmbilightRgb(
          `${Math.round(r / count)}, ${Math.round(g / count)}, ${Math.round(b / count)}`,
        );
      } catch {
        setAmbilightRgb('124, 92, 255');
      }
    };
  }, [movie?.posterUrl]);

  const handleDateChange = (iso: string) => {
    setSelectedDate(iso);
    window.history.replaceState(null, '', `${pathname}?date=${iso}`);
  };

  const { data: showGroups, isLoading: loadingShows } = useQuery({
    queryKey: ['shows', movie?.id, city, selectedDate],
    queryFn: () =>
      api.get<TheatreShowGroup[]>(
        `/shows?movieId=${movie!.id}&city=${encodeURIComponent(city)}&date=${selectedDate}`,
      ),
    enabled: Boolean(movie?.id),
    refetchInterval: 20000,
  });

  const { data: reviewSummary } = useQuery({
    queryKey: ['review-summary', movie?.id],
    queryFn: () =>
      api.get<ReviewSummary>(`/ai/movies/${movie!.id}/review-summary`),
    enabled: Boolean(movie?.id),
  });

  const { data: wishlist } = useQuery({
    queryKey: ['wishlist'],
    queryFn: () => api.get<{ movieId: string }[]>('/wishlist'),
    enabled: Boolean(user),
  });

  const isWishlisted = Boolean(wishlist?.some((w) => w.movieId === movie?.id));

  const toggleWishlist = useMutation({
    mutationFn: () =>
      api.post<{ wishlisted: boolean }>(`/wishlist/${movie!.id}/toggle`, {}),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ['wishlist'] });
      const prev = queryClient.getQueryData<{ movieId: string }[]>(['wishlist']);
      queryClient.setQueryData<{ movieId: string }[]>(['wishlist'], (old = []) =>
        old.some((w) => w.movieId === movie!.id)
          ? old.filter((w) => w.movieId !== movie!.id)
          : [...old, { movieId: movie!.id }],
      );
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(['wishlist'], ctx.prev);
      toast.error(err instanceof ApiError ? err.message : 'Sign in to wishlist');
    },
    onSuccess: (res) => {
      toast.success(
        res.wishlisted
          ? 'Saved to wishlist — we’ll alert you when shows open.'
          : 'Removed from wishlist',
      );
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['wishlist'] });
    },
  });

  const submitReview = useMutation({
    mutationFn: (values: ReviewFormValues) =>
      api.post('/reviews', { movieId: movie!.id, ...values }),
    onSuccess: () => {
      resetReviewForm({ rating: 5, comment: '' });
      queryClient.invalidateQueries({ queryKey: ['movie', slug] });
      queryClient.invalidateQueries({ queryKey: ['review-summary', movie?.id] });
      toast.success('Review posted!');
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Could not post review');
    },
  });

  if (isLoading || !movie) {
    return (
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-12 sm:px-6">
        <Skeleton className="h-72 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  return (
    <div className="pb-20">
      {/* Mockup Panel 3 Hero Showcase */}
      <section className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
        <div className="rounded-3xl border border-subtle bg-surface p-5 shadow-card sm:p-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            {/* Left Wide Backdrop Poster */}
            <div className="relative overflow-hidden rounded-2xl border border-subtle bg-surface-elevated lg:col-span-7">
              <div className="relative aspect-[16/10] w-full overflow-hidden">
                <CinematicImage
                  src={
                    movie.backdropUrl?.replace('/t/p/original/', '/t/p/w1280/') ||
                    movie.posterUrl
                  }
                  alt={movie.title}
                  fill
                  priority
                  className="object-cover"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 transition-colors duration-700"
                  style={{
                    background: `linear-gradient(135deg, rgba(${ambilightRgb}, 0.25), rgba(15, 23, 42, 0.35))`,
                  }}
                />
                {movie.trailerUrl && (
                  <button
                    type="button"
                    onClick={() => setShowTrailer(true)}
                    aria-label="Play trailer"
                    className="group absolute inset-0 flex items-center justify-center bg-black/15 transition-colors hover:bg-black/30"
                  >
                    <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/95 text-brand shadow-elevated transition-transform group-hover:scale-110">
                      <Play className="ml-0.5 h-6 w-6 fill-current" />
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Right Clean Details & CTA */}
            <div className="space-y-5 lg:col-span-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2">
                  <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
                    {movie.title}
                  </h1>
                  <div className="flex items-center gap-2 text-sm font-medium text-ink">
                    <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
                    <span className="font-semibold">
                      {movie.ratingCount > 0
                        ? `${movie.ratingAvg.toFixed(1)}/5`
                        : 'Premiere'}
                    </span>
                    <span className="text-ink-secondary">
                      {movie.ratingCount > 0
                        ? `(${movie.ratingCount} verified reviews)`
                        : 'New Release'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleWishlist.mutate()}
                  aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-all ${
                    isWishlisted
                      ? 'border-brand bg-brand/10 text-brand'
                      : 'border-subtle bg-surface-elevated text-ink-secondary hover:border-brand/40 hover:text-ink'
                  }`}
                >
                  <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-current' : ''}`} />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {movie.genres.map((g) => (
                  <span
                    key={g.id}
                    className="rounded-full border border-subtle bg-surface-elevated px-3 py-1 text-xs font-medium text-ink"
                  >
                    {g.name}
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-ink-muted" />
                  {Math.floor(movie.durationMins / 60)}h {movie.durationMins % 60}m
                </span>
                <span className="rounded border border-subtle px-2 py-0.5 text-xs font-semibold text-ink">
                  {movie.certification}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Globe className="h-4 w-4 text-ink-muted" />
                  {movie.language}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Film className="h-4 w-4 text-ink-muted" />
                  {movie.formats.join(', ')}
                </span>
              </div>

              <p className="text-sm leading-relaxed text-ink-secondary sm:text-base">
                {movie.synopsis}
              </p>

              <div className="flex flex-col gap-3 pt-1 sm:flex-row">
                <a href="#showtimes" className="flex-1">
                  <Button variant="primary" size="lg" className="w-full gap-2">
                    Book Tickets
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </a>
                {movie.trailerUrl && (
                  <Button
                    variant="outline"
                    size="lg"
                    onClick={() => setShowTrailer(true)}
                    className="gap-2"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Watch Trailer
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* Trailers & Clips + Cast Row (Mockup Panel 3 Bottom) */}
          <div className="mt-8 grid grid-cols-1 gap-8 border-t border-subtle pt-8 lg:grid-cols-12">
            {movie.trailerUrl && (
              <div className="space-y-3 lg:col-span-5">
                <h2 className="font-heading text-base font-bold text-ink">
                  Trailers &amp; Clips
                </h2>
                <button
                  type="button"
                  onClick={() => setShowTrailer(true)}
                  className="group relative block aspect-video w-full overflow-hidden rounded-2xl border border-subtle bg-surface-elevated text-left"
                >
                  <CinematicImage
                    src={
                      movie.backdropUrl?.replace('/t/p/original/', '/t/p/w780/') ||
                      movie.posterUrl
                    }
                    alt={`${movie.title} trailer preview`}
                    fill
                    className="object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 flex items-center justify-center bg-black/25 transition-colors group-hover:bg-black/40">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-brand shadow-elevated transition-transform group-hover:scale-110">
                      <Play className="ml-0.5 h-5 w-5 fill-current" />
                    </span>
                  </div>
                </button>
              </div>
            )}

            {Array.isArray(movie.cast) && movie.cast.length > 0 && (
              <div
                className={`space-y-3 ${
                  movie.trailerUrl ? 'lg:col-span-7' : 'lg:col-span-12'
                }`}
              >
                <h2 className="font-heading text-base font-bold text-ink">
                  Cast
                </h2>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {movie.cast.slice(0, 8).map((actor) => (
                    <div
                      key={actor.name}
                      className="flex flex-col items-center rounded-2xl border border-subtle bg-surface-elevated/60 p-3 text-center"
                    >
                      <div className="flex h-14 w-14 items-center justify-center rounded-full border border-brand/30 bg-brand/10 text-lg font-bold text-brand">
                        {actor.name.charAt(0)}
                      </div>
                      <p className="mt-2.5 line-clamp-1 text-xs font-semibold text-ink sm:text-sm">
                        {actor.name}
                      </p>
                      <p className="line-clamp-1 text-[11px] text-ink-secondary">
                        {actor.role}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-12 px-4 pt-10 sm:px-6">
        {/* Custom Date Strip & Showtimes */}
        <section id="showtimes" className="space-y-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-heading text-2xl font-bold text-ink">
                Showtimes in {city}
              </h2>
              <p className="text-sm text-ink-secondary">
                {user
                  ? 'Select a date, format, and showtime to enter the live hall map'
                  : 'Browse live showtimes below — sign in required to select seats & book'}
              </p>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {dates.map((d) => (
                <button
                  key={d.iso}
                  type="button"
                  onClick={() => handleDateChange(d.iso)}
                  className={`flex min-w-[66px] flex-col items-center rounded-control border px-3 py-2 text-xs transition-all ${
                    selectedDate === d.iso
                      ? 'border-brand bg-gold-gradient text-brand-foreground shadow-glow'
                      : 'border-subtle bg-surface text-ink-secondary hover:border-brand/50 hover:text-ink'
                  }`}
                >
                  <span className="font-medium">{d.day}</span>
                  <span className="text-base font-bold">{d.num}</span>
                  <span>{d.month}</span>
                </button>
              ))}
            </div>
          </div>

          {/* TicketNew-style Format & Time-of-Day Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-subtle bg-surface px-4 py-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {['ALL', ...(movie.formats || [])].map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setFormatFilter(fmt)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                    formatFilter === fmt
                      ? 'bg-brand text-brand-foreground'
                      : 'bg-surface-elevated text-ink-secondary hover:text-ink'
                  }`}
                >
                  {fmt === 'ALL' ? 'All Formats' : fmt}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'ALL', label: 'Any Time' },
                  { id: 'MORNING', label: 'Morning (<12p)' },
                  { id: 'AFTERNOON', label: 'Afternoon (12-4p)' },
                  { id: 'EVENING', label: 'Evening (4-8p)' },
                  { id: 'NIGHT', label: 'Night (8p+)' },
                ] as const
              ).map((win) => (
                <button
                  key={win.id}
                  type="button"
                  onClick={() => setTimeWindow(win.id)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    timeWindow === win.id
                      ? 'border border-brand bg-brand/10 font-semibold text-brand'
                      : 'border border-subtle bg-surface text-ink-secondary hover:text-ink'
                  }`}
                >
                  {win.label}
                </button>
              ))}
            </div>
          </div>

          {loadingShows ? (
            <div className="space-y-3">
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
            </div>
          ) : (() => {
            const filteredGroups = (showGroups || [])
              .map((group) => ({
                ...group,
                shows: group.shows.filter((s) => {
                  if (formatFilter !== 'ALL' && s.format !== formatFilter) {
                    return false;
                  }
                  if (timeWindow !== 'ALL') {
                    const hr = new Date(s.startTime).getHours();
                    if (timeWindow === 'MORNING' && hr >= 12) return false;
                    if (timeWindow === 'AFTERNOON' && (hr < 12 || hr >= 16)) return false;
                    if (timeWindow === 'EVENING' && (hr < 16 || hr >= 20)) return false;
                    if (timeWindow === 'NIGHT' && hr < 20) return false;
                  }
                  return true;
                }),
              }))
              .filter((g) => g.shows.length > 0);

            return filteredGroups.length > 0 ? (
            <div className="space-y-4">
              {filteredGroups.map((group) => (
                <Card key={group.theatre.id} className="p-5">
                  <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                    <div>
                      <h3 className="font-heading text-lg font-semibold text-ink">
                        {group.theatre.name}
                      </h3>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-secondary">
                        <MapPin className="h-3.5 w-3.5 text-brand" />
                        {group.theatre.address}, {group.theatre.city}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      {group.shows.map((show) => {
                        const available = Math.max(0, show.totalSeats - show.bookedSeats);
                        const fillPct = show.totalSeats
                          ? Math.round((show.bookedSeats / show.totalSeats) * 100)
                          : 0;
                        const statusLabel =
                          fillPct >= 75
                            ? 'Almost Full'
                            : fillPct >= 15
                              ? 'Filling Fast'
                              : `${available} open`;
                        return (
                          <Link
                            key={show.id}
                            href={`/shows/${show.id}/seats`}
                            className="group flex min-w-[130px] flex-col items-center rounded-control border border-subtle bg-elevated px-4 py-2.5 text-center transition-all hover:-translate-y-0.5 hover:border-brand hover:bg-brand/15"
                          >
                            <span className="text-sm font-bold text-semantic-success group-hover:text-brand">
                              {formatShowTime(show.startTime)}
                            </span>
                            <span className="mt-0.5 text-[11px] text-ink-secondary">
                              {show.format} • {formatINR(show.priceRegular)}
                            </span>
                            <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-surface">
                              <div
                                className={`h-full rounded-full ${
                                  fillPct >= 75
                                    ? 'bg-semantic-danger'
                                    : fillPct >= 15
                                      ? 'bg-semantic-warning'
                                      : 'bg-semantic-success'
                                }`}
                                style={{ width: `${Math.max(8, fillPct)}%` }}
                              />
                            </div>
                            <span className="mt-1 text-[10px] text-ink-secondary">
                              {statusLabel}
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <Card className="p-8 text-center text-ink-secondary">
              <Calendar className="mx-auto h-8 w-8 text-brand" />
              <p className="mt-2">
                No screenings match your filter in {city} on {selectedDate}.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {(formatFilter !== 'ALL' || timeWindow !== 'ALL') && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setFormatFilter('ALL');
                      setTimeWindow('ALL');
                    }}
                  >
                    Clear Filters
                  </Button>
                )}
                <Link href="/showtimes">
                  <Button size="sm">View All City Showtimes</Button>
                </Link>
              </div>
            </Card>
          );
          })()}
        </section>

        {/* AI Review Intelligence */}
        {reviewSummary && (
          <Card className="border-violet/35 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <AiBadge label="AI Review Pulse" />
                <Badge
                  variant={
                    reviewSummary.sentiment === 'Positive'
                      ? 'emerald'
                      : reviewSummary.sentiment === 'Negative'
                        ? 'rose'
                        : 'amber'
                  }
                >
                  {reviewSummary.sentiment} Sentiment
                </Badge>
              </div>
              <AiFeedbackButtons traceId={reviewSummary.traceId} />
            </div>
            <p className="mt-3 text-sm text-ink-secondary">
              {reviewSummary.summary}
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="rounded-control border border-subtle bg-elevated p-3.5">
                <p className="text-xs font-bold uppercase tracking-wider text-semantic-success">
                  Highlights
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-ink-secondary">
                  {reviewSummary.pros.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-control border border-subtle bg-elevated p-3.5">
                <p className="text-xs font-bold uppercase tracking-wider text-brand">
                  Watch-outs
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-ink-secondary">
                  {reviewSummary.cons.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            </div>
          </Card>
        )}

        {/* Verified Reviews (RHF + Zod) */}
        <section className="grid gap-8 md:grid-cols-3">
          <Card className="p-6 md:col-span-1">
            <h3 className="font-heading text-lg font-bold text-ink">
              Write a Review
            </h3>
            <p className="mt-1 text-xs text-ink-secondary">
              Verified ticket holders can rate and review this screening.
            </p>
            <form
              onSubmit={handleSubmit((v) => submitReview.mutateAsync(v))}
              noValidate
              className="mt-4 space-y-4"
            >
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`Rate ${n} stars`}
                    onClick={() => setValue('rating', n, { shouldValidate: true })}
                    className="p-1"
                  >
                    <Star
                      className={`h-6 w-6 ${
                        n <= currentRating
                          ? 'fill-brand text-brand'
                          : 'text-ink-secondary/40'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <FormField
                id="review-comment"
                label="Your Review"
                error={errors.comment?.message}
              >
                <textarea
                  id="review-comment"
                  rows={4}
                  aria-invalid={Boolean(errors.comment)}
                  placeholder="Share your screening impression..."
                  className="w-full rounded-control border border-subtle bg-elevated p-3 text-sm text-ink placeholder:text-ink-secondary/60 focus:border-violet focus:outline-none focus:ring-2 focus:ring-violet/35 aria-[invalid=true]:border-semantic-danger"
                  {...register('comment')}
                />
              </FormField>
              <Button
                type="submit"
                className="w-full"
                disabled={!user || isSubmitting || submitReview.isPending}
              >
                {!user
                  ? 'Sign in to Review'
                  : isSubmitting || submitReview.isPending
                    ? 'Posting...'
                    : 'Post Review'}
              </Button>
            </form>
          </Card>

          <div className="space-y-4 md:col-span-2">
            <h3 className="font-heading text-lg font-bold text-ink">
              Audience Reviews ({movie.reviews.length})
            </h3>
            {movie.reviews.length === 0 ? (
              <Card className="p-6 text-sm text-ink-secondary">
                No reviews yet — be the first verified ticket holder to weigh in.
              </Card>
            ) : (
              movie.reviews.map((rev) => (
                <Card key={rev.id} className="p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-ink">
                        {rev.user.name}
                      </span>
                      {rev.isVerifiedBooking && (
                        <Badge variant="emerald">Verified Guest</Badge>
                      )}
                    </div>
                    <span className="flex items-center gap-1 text-sm font-semibold text-brand">
                      <Star className="h-4 w-4 fill-brand text-brand" />
                      {rev.rating}/5
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-ink-secondary">{rev.comment}</p>
                </Card>
              ))
            )}
          </div>
        </section>
      </div>

      {showTrailer && movie.trailerUrl && (
        <TrailerModal
          title={movie.title}
          trailerUrl={movie.trailerUrl}
          onClose={() => setShowTrailer(false)}
        />
      )}
    </div>
  );
}
