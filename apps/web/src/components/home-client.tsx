'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  Flame,
  Pause,
  Play,
  Search,
  Sparkles,
  Star,
  Ticket,
  X,
} from 'lucide-react';
import { MovieStatus } from '@lumora/shared';
import { api } from '@/lib/api';
import { useAppStore } from '@/store/useAppStore';
import { EASE_CINEMATIC } from '@/lib/motion';
import { Badge, Card, Skeleton } from '@/components/ui/primitives';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { CinematicImage } from '@/components/ui/cinematic-image';
import { AiBadge, AiFeedbackButtons } from '@/components/ai/ai-badge';

export interface GenreItem {
  id: string;
  name: string;
  slug: string;
}

export interface MovieItem {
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
  backdropUrl?: string | null;
  trailerUrl?: string | null;
  status: MovieStatus;
  ratingAvg: number;
  ratingCount: number;
  genres: GenreItem[];
}

export interface LivePulseResponse {
  activeCities: number;
  activeTheatres: number;
  nowShowingCount: number;
  upcomingCount: number;
  showsNext24h: number;
  confirmedTicketsCount: number;
  totalRevenuePaise: number;
  hottestMovies: {
    id: string;
    title: string;
    slug: string;
    posterUrl: string;
    ratingAvg: number;
    activeShowCount: number;
    bookedSeats: number;
    totalCapacity: number;
    fillPct: number;
  }[];
  updatedAt: string;
}

interface RecommendationsResponse {
  traceId: string;
  reason: string;
  movies: MovieItem[];
}

function formatRuntime(mins: number) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function HomeClient({
  initialMovies,
  initialGenres,
  initialPulse,
}: {
  initialMovies?: MovieItem[];
  initialGenres?: GenreItem[];
  initialPulse?: LivePulseResponse;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { city, user } = useAppStore();

  const [tab, setTab] = useState<MovieStatus>(
    (searchParams.get('tab') as MovieStatus) || MovieStatus.NOW_SHOWING,
  );
  const [searchInput, setSearchInput] = useState(searchParams.get('q') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(
    searchParams.get('q') || '',
  );
  const [aiSearchMode, setAiSearchMode] = useState(true);
  const [genre, setGenre] = useState(searchParams.get('genre') || '');
  const [language, setLanguage] = useState(searchParams.get('lang') || '');
  const [format, setFormat] = useState(searchParams.get('format') || '');
  const [minRating, setMinRating] = useState(searchParams.get('rating') || '');
  const [activeIdx, setActiveIdx] = useState(-1);
  const [searchFocused, setSearchFocused] = useState(false);

  // Accessible Showcase Carousel state
  const [slideIdx, setSlideIdx] = useState(0);
  const [carouselPlaying, setCarouselPlaying] = useState(true);
  const [heroHovered, setHeroHovered] = useState(false);
  const [heroFocused, setHeroFocused] = useState(false);
  const [heroOnScreen, setHeroOnScreen] = useState(true);
  const [trailerUrl, setTrailerUrl] = useState<string | null>(null);
  const heroSectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const p = new URLSearchParams();
    if (tab !== MovieStatus.NOW_SHOWING) p.set('tab', tab);
    if (debouncedSearch) p.set('q', debouncedSearch);
    if (genre) p.set('genre', genre);
    if (language) p.set('lang', language);
    if (format) p.set('format', format);
    if (minRating) p.set('rating', minRating);
    const qs = p.toString();
    const nextUrl = qs ? `${pathname}?${qs}` : pathname;
    if (window.location.pathname + window.location.search !== nextUrl) {
      window.history.replaceState(window.history.state, '', nextUrl);
    }
  }, [tab, debouncedSearch, genre, language, format, minRating, pathname]);

  const { data: genres } = useQuery({
    queryKey: ['genres'],
    queryFn: () => api.get<GenreItem[]>('/movies/meta/genres'),
    initialData: initialGenres,
  });

  const { data: livePulse } = useQuery({
    queryKey: ['live-pulse'],
    queryFn: () => api.get<LivePulseResponse>('/movies/meta/live-pulse'),
    initialData: initialPulse,
    refetchInterval: 15000,
  });

  const { data: recs } = useQuery({
    queryKey: ['ai-recommendations', user?.id],
    queryFn: () => api.get<RecommendationsResponse>('/ai/recommendations'),
  });

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set('status', tab);
    if (debouncedSearch) params.set('search', debouncedSearch);
    if (genre) params.set('genre', genre);
    if (language) params.set('language', language);
    if (format) params.set('format', format);
    if (minRating) params.set('minRating', minRating);
    return params.toString();
  }, [tab, debouncedSearch, genre, language, format, minRating]);

  const useSemantic = aiSearchMode && debouncedSearch.length >= 3;
  const isDefaultQuery =
    tab === MovieStatus.NOW_SHOWING &&
    !debouncedSearch &&
    !genre &&
    !language &&
    !format &&
    !minRating;

  const {
    data: movies,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['movies', useSemantic ? `ai:${debouncedSearch}` : queryString],
    queryFn: () =>
      useSemantic
        ? api.get<MovieItem[]>(
            `/ai/search?q=${encodeURIComponent(debouncedSearch)}`,
          )
        : api.get<MovieItem[]>(`/movies?${queryString}`),
    initialData: isDefaultQuery && !useSemantic ? initialMovies : undefined,
  });

  const showcaseMovies = useMemo(
    () => initialMovies || movies || [],
    [initialMovies, movies],
  );
  const featuredSlides = useMemo(
    () => showcaseMovies.slice(0, 5),
    [showcaseMovies],
  );
  const safeSlideIdx =
    featuredSlides.length > 0 ? slideIdx % featuredSlides.length : 0;
  const featured = featuredSlides[safeSlideIdx];
  const nowShowingRow = showcaseMovies.slice(0, 6);

  useEffect(() => {
    const el = heroSectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      ([entry]) => setHeroOnScreen(entry.isIntersecting),
      { threshold: 0.15 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (
      !carouselPlaying ||
      heroHovered ||
      heroFocused ||
      !heroOnScreen ||
      featuredSlides.length <= 1
    ) {
      return;
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reduced.matches || document.hidden) return;

    const timer = setInterval(() => {
      if (!document.hidden) {
        setSlideIdx((prev) => (prev + 1) % featuredSlides.length);
      }
    }, 5500);

    return () => clearInterval(timer);
  }, [
    carouselPlaying,
    heroHovered,
    heroFocused,
    heroOnScreen,
    featuredSlides.length,
  ]);

  const quickSuggestions = useMemo(() => {
    if (!searchInput.trim() || !movies) return [];
    return movies.slice(0, 5);
  }, [searchInput, movies]);

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!quickSuggestions.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(quickSuggestions.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(-1, i - 1));
    } else if (e.key === 'Enter' && activeIdx >= 0) {
      e.preventDefault();
      router.push(`/movies/${quickSuggestions[activeIdx].slug}`);
    } else if (e.key === 'Escape') {
      setSearchFocused(false);
      setActiveIdx(-1);
    }
  };

  const handlePrefetchMovie = (slug: string) => {
    router.prefetch(`/movies/${slug}`);
    queryClient.prefetchQuery({
      queryKey: ['movie', slug],
      queryFn: () => api.get(`/movies/${slug}`),
      staleTime: 60 * 1000,
    });
  };

  return (
    <div className="overflow-x-clip pb-16">
      {/* Clean CineBook-Inspired Hero Showcase Card */}
      <section
        ref={heroSectionRef}
        onPointerEnter={() => setHeroHovered(true)}
        onPointerLeave={() => setHeroHovered(false)}
        onFocusCapture={() => setHeroFocused(true)}
        onBlurCapture={() => setHeroFocused(false)}
        aria-roledescription="carousel"
        aria-label="Featured Screenings"
        className="mx-auto max-w-7xl px-4 pt-6 sm:px-6"
      >
        <div className="relative min-h-[340px] overflow-hidden rounded-3xl border border-subtle bg-surface shadow-card lg:min-h-[390px]">
          {/* Soft atmospheric sky-blue / velvet gradient overlay */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-surface via-surface/95 to-brand/10"
          />

          {featured?.backdropUrl && (
            <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-3/5 overflow-hidden md:block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={featured.backdropUrl.replace('/t/p/original/', '/t/p/w780/')}
                alt=""
                decoding="async"
                loading="lazy"
                className="animate-ken-burns h-full w-full object-cover opacity-80"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-surface via-surface/55 to-transparent" />
            </div>
          )}

          <div className="relative z-10 grid items-center gap-6 px-6 py-9 sm:px-10 md:grid-cols-12 md:py-11">
            <div className="space-y-4 md:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="amber" className="gap-1.5 px-3 py-1">
                  <Sparkles className="h-3.5 w-3.5" />
                  Now in {city}
                </Badge>
                {featured && (
                  <Badge variant="slate" className="gap-1.5">
                    <Star className="h-3 w-3 fill-brand text-brand" />
                    {featured.title} •{' '}
                    {featured.ratingCount > 0
                      ? featured.ratingAvg.toFixed(1)
                      : 'Premiere'}{' '}
                    • {formatRuntime(featured.durationMins)}
                  </Badge>
                )}
              </div>

              <AnimatePresence initial={false} mode="sync">
                <motion.div
                  key={featured?.id || 'hero-copy'}
                  initial={{ opacity: 0.7, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, ease: EASE_CINEMATIC }}
                  className="space-y-3"
                >
                  <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink sm:text-5xl lg:leading-[1.08]">
                    Experience Cinema{' '}
                    <span className="text-brand">Like Never Before</span>
                  </h1>
                  <p className="line-clamp-2 max-w-lg text-sm leading-relaxed text-ink-secondary sm:text-base">
                    {featured
                      ? `${featured.title}: ${featured.synopsis}`
                      : 'Book your favourite movies with ease and enjoy the show across IMAX Laser & Dolby Atmos screens.'}
                  </p>
                </motion.div>
              </AnimatePresence>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {featured && (
                  <Link href={`/movies/${featured.slug}`}>
                    <Button size="lg" className="rounded-full px-6 gap-2">
                      Book Tickets
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                )}
                {featured?.trailerUrl && (
                  <Button
                    variant="outline"
                    size="lg"
                    className="rounded-full gap-2 bg-surface/90"
                    onClick={() => setTrailerUrl(featured.trailerUrl!)}
                  >
                    <Play className="h-4 w-4 text-brand" />
                    Watch Trailer
                  </Button>
                )}
              </div>

              {/* Carousel Navigation Controls */}
              {featuredSlides.length > 1 && (
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Previous featured movie"
                      onClick={() =>
                        setSlideIdx(
                          (prev) =>
                            (prev - 1 + featuredSlides.length) %
                            featuredSlides.length,
                        )
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-subtle bg-surface text-ink-secondary shadow-sm transition-colors hover:border-brand hover:text-brand"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={
                        carouselPlaying
                          ? 'Pause showcase rotation'
                          : 'Play showcase rotation'
                      }
                      onClick={() => setCarouselPlaying((p) => !p)}
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-subtle bg-surface text-ink-secondary shadow-sm transition-colors hover:border-brand hover:text-brand"
                    >
                      {carouselPlaying ? (
                        <Pause className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label="Next featured movie"
                      onClick={() =>
                        setSlideIdx((prev) => (prev + 1) % featuredSlides.length)
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-subtle bg-surface text-ink-secondary shadow-sm transition-colors hover:border-brand hover:text-brand"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {featuredSlides.map((s, idx) => (
                      <button
                        key={s.id}
                        type="button"
                        aria-label={`Show Slide ${idx + 1}: ${s.title}`}
                        aria-current={idx === safeSlideIdx ? 'true' : undefined}
                        onClick={() => setSlideIdx(idx)}
                        className={`h-2 rounded-full transition-all duration-300 ${
                          idx === safeSlideIdx
                            ? 'w-7 bg-brand'
                            : 'w-2 bg-ink-secondary/35 hover:bg-ink-secondary'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Featured Poster Card Accent */}
            <div className="hidden justify-end md:col-span-5 md:flex">
              {featured && (
                <Link
                  href={`/movies/${featured.slug}`}
                  className="group relative h-64 w-44 overflow-hidden rounded-2xl border-2 border-surface shadow-card transition-transform duration-300 hover:-translate-y-1.5"
                >
                  <CinematicImage
                    src={featured.posterUrl}
                    alt={featured.title}
                    fill
                    priority
                    className="object-cover"
                  />
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Now Showing Horizontal Showcase Row (Mockup Panel 1) */}
      {nowShowingRow.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-9 sm:px-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-heading text-xl font-bold text-ink">
              Now Showing
            </h2>
            <a
              href="#all-movies"
              className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline"
            >
              See All
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {nowShowingRow.map((m) => (
              <Link
                key={m.id}
                href={`/movies/${m.slug}`}
                onMouseEnter={() => handlePrefetchMovie(m.slug)}
                className="group block space-y-2 transition-transform duration-200 hover:-translate-y-1"
              >
                <div className="relative aspect-[2/3] overflow-hidden rounded-2xl border border-subtle bg-elevated shadow-sm">
                  <CinematicImage
                    src={m.posterUrl}
                    alt=""
                    fill
                    className="object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <p className="truncate text-center text-sm font-semibold text-ink group-hover:text-brand">
                  {m.title}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Live Box-Office Pulse Telemetry Bar */}
      {livePulse && (
        <section className="mx-auto max-w-7xl px-4 pt-7 sm:px-6">
          <div className="flex flex-col gap-2.5 rounded-2xl border border-subtle bg-surface px-4 py-3 shadow-sm lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
              <span className="inline-flex items-center gap-1.5 font-semibold text-semantic-success">
                <span className="h-2 w-2 animate-pulse rounded-full bg-semantic-success" />
                Live Box Office
              </span>
              <span>•</span>
              <span>
                <strong className="text-ink">{livePulse.activeTheatres}</strong> Theatres across{' '}
                <strong className="text-ink">{livePulse.activeCities}</strong> Cities
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <Activity className="h-3.5 w-3.5 text-brand" />
                <strong className="text-ink">{livePulse.showsNext24h}</strong> Shows Today
              </span>
              <span>•</span>
              <span>
                <strong className="text-brand">{livePulse.confirmedTicketsCount}</strong> Tickets Booked
              </span>
            </div>

            <div className="flex min-w-0 max-w-full items-center gap-2 overflow-x-auto pb-0.5">
              {livePulse.hottestMovies.slice(0, 4).map((m) => (
                <Link
                  key={m.id}
                  href={`/movies/${m.slug}`}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-subtle bg-elevated px-3 py-1 text-[11px] text-ink transition-colors hover:border-brand/60"
                >
                  <Flame className="h-3 w-3 text-brand" />
                  <span className="max-w-[120px] truncate font-semibold">
                    {m.title}
                  </span>
                  <span className="text-semantic-warning">
                    {m.fillPct > 0 ? `${m.fillPct}% full` : `${m.ratingAvg.toFixed(1)}★`}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* All Movies Discovery Section (Mockup Panel 2) */}
      <section id="all-movies" className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="font-heading text-2xl font-bold text-ink">
              All Movies
            </h2>
            <p className="mt-0.5 text-sm text-ink-secondary">
              Discover the latest movies and book your tickets
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-full border border-subtle bg-surface p-1 shadow-sm">
              {[
                { label: 'Now Showing', value: MovieStatus.NOW_SHOWING },
                { label: 'Upcoming', value: MovieStatus.UPCOMING },
              ].map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setTab(item.value)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                    tab === item.value
                      ? 'bg-gold-gradient text-brand-foreground shadow-sm'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="relative flex w-full items-center gap-2 sm:w-80">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-ink-secondary" />
                <Input
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    setActiveIdx(-1);
                  }}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder={
                    aiSearchMode
                      ? 'Search movies or mood...'
                      : 'Search movie titles...'
                  }
                  aria-label="Search movies"
                  aria-autocomplete="list"
                  className="rounded-full pl-10"
                />
                {searchFocused && quickSuggestions.length > 0 && (
                  <div
                    role="listbox"
                    className="absolute inset-x-0 top-12 z-30 overflow-hidden rounded-2xl border border-subtle bg-surface shadow-card"
                  >
                    {quickSuggestions.map((item, idx) => (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={idx === activeIdx}
                        onMouseDown={() => router.push(`/movies/${item.slug}`)}
                        className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-xs transition-colors ${
                          idx === activeIdx
                            ? 'bg-brand/15 font-semibold text-brand-ink'
                            : 'text-ink-secondary hover:bg-elevated'
                        }`}
                      >
                        <span className="font-semibold text-ink">{item.title}</span>
                        <span>
                          {item.language} • {formatRuntime(item.durationMins)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setAiSearchMode((v) => !v)}
                title="Toggle AI semantic mood & typo search"
                className={`h-11 shrink-0 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                  aiSearchMode
                    ? 'border-brand/40 bg-brand/10 text-brand-ink'
                    : 'border-subtle bg-surface text-ink-secondary'
                }`}
              >
                AI Search
              </button>
            </div>
          </div>
        </div>

        {/* Genre Pills Row + Compact Secondary Filters */}
        <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setGenre('')}
              className={`shrink-0 rounded-full border px-4 py-1.5 text-xs font-semibold transition-all ${
                genre === ''
                  ? 'border-brand bg-gold-gradient text-brand-foreground shadow-sm'
                  : 'border-subtle bg-surface text-ink-secondary hover:border-brand/40 hover:text-ink'
              }`}
            >
              All
            </button>
            {genres?.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGenre(genre === g.slug ? '' : g.slug)}
                className={`shrink-0 rounded-full border px-4 py-1.5 text-xs font-semibold transition-all ${
                  genre === g.slug
                    ? 'border-brand bg-gold-gradient text-brand-foreground shadow-sm'
                    : 'border-subtle bg-surface text-ink-secondary hover:border-brand/40 hover:text-ink'
                }`}
              >
                {g.name}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2 sm:flex sm:items-center">
            <select
              aria-label="Filter by language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="h-9 rounded-full border border-subtle bg-surface px-3 text-xs font-medium text-ink focus:border-brand focus:outline-none"
            >
              <option value="">All Languages</option>
              <option value="English">English</option>
              <option value="Hindi">Hindi</option>
              <option value="Tamil">Tamil</option>
              <option value="Telugu">Telugu</option>
              <option value="Kannada">Kannada</option>
            </select>

            <select
              aria-label="Filter by format"
              value={format}
              onChange={(e) => setFormat(e.target.value)}
              className="h-9 rounded-full border border-subtle bg-surface px-3 text-xs font-medium text-ink focus:border-brand focus:outline-none"
            >
              <option value="">All Formats</option>
              <option value="2D">2D</option>
              <option value="3D">3D</option>
              <option value="IMAX">IMAX</option>
              <option value="4DX">4DX</option>
            </select>

            <select
              aria-label="Filter by minimum rating"
              value={minRating}
              onChange={(e) => setMinRating(e.target.value)}
              className="h-9 rounded-full border border-subtle bg-surface px-3 text-xs font-medium text-ink focus:border-brand focus:outline-none"
            >
              <option value="">Any Rating</option>
              <option value="4">4+ Stars</option>
              <option value="3">3+ Stars</option>
            </select>
          </div>
        </div>

        {/* 4-Column White Movie Grid */}
        {isLoading ? (
          <div className="mt-7 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Card key={i} className="overflow-hidden p-3">
                <Skeleton className="aspect-[2/3] w-full" />
                <Skeleton className="mt-3 h-5 w-3/4" />
                <Skeleton className="mt-2 h-4 w-1/2" />
              </Card>
            ))}
          </div>
        ) : isError ? (
          <Card className="mt-7 flex flex-col items-center justify-center py-16 text-center">
            <Film className="h-10 w-10 text-semantic-danger" />
            <h2 className="mt-3 text-lg font-semibold text-ink">
              Couldn’t load screenings
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Check your connection and try again.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => refetch()}
            >
              Retry
            </Button>
          </Card>
        ) : movies && movies.length > 0 ? (
          <div className="mt-7 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {movies.map((movie, idx) => (
              <Card
                key={movie.id}
                className="group flex flex-col overflow-hidden p-3 transition-all duration-300 hover:-translate-y-1 hover:border-brand/50"
              >
                <Link
                  href={`/movies/${movie.slug}`}
                  onMouseEnter={() => handlePrefetchMovie(movie.slug)}
                  className="relative aspect-[2/3] overflow-hidden rounded-xl bg-elevated"
                >
                  <CinematicImage
                    src={movie.posterUrl}
                    alt={movie.title}
                    fill
                    priority={idx === 0}
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <span className="absolute right-2.5 top-2.5 rounded-full bg-surface/90 px-2.5 py-0.5 text-[11px] font-bold text-ink shadow-sm backdrop-blur">
                    {movie.certification}
                  </span>
                </Link>

                <div className="flex flex-1 flex-col justify-between pt-3.5">
                  <div>
                    <Link
                      href={`/movies/${movie.slug}`}
                      className="block truncate font-heading text-base font-bold text-ink group-hover:text-brand"
                    >
                      {movie.title}
                    </Link>
                    <div className="mt-1.5 flex items-center gap-2.5 text-xs text-ink-secondary">
                      <span className="inline-flex items-center gap-1 font-semibold text-ink">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                        {movie.ratingCount > 0
                          ? movie.ratingAvg.toFixed(1)
                          : 'New'}
                      </span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {formatRuntime(movie.durationMins)}
                      </span>
                      {movie.status === MovieStatus.UPCOMING && (
                        <>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1 text-brand-ink">
                            <Calendar className="h-3 w-3" />
                            {new Date(movie.releaseDate).toLocaleDateString()}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <Link
                    href={`/movies/${movie.slug}`}
                    className="mt-3.5 block"
                  >
                    <Button size="sm" className="w-full gap-1.5">
                      <Ticket className="h-3.5 w-3.5" />
                      Book Tickets
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="mt-7 flex flex-col items-center justify-center py-16 text-center">
            <Film className="h-10 w-10 text-ink-secondary" />
            <h2 className="mt-3 text-lg font-semibold text-ink">
              No screenings match those filters
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Try clearing your filters or switching to mood search.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => {
                setSearchInput('');
                setDebouncedSearch('');
                setGenre('');
                setLanguage('');
                setFormat('');
                setMinRating('');
              }}
            >
              Reset Filters
            </Button>
          </Card>
        )}
      </section>

      {/* Curated AI Picks */}
      {recs && recs.movies.length > 0 && !debouncedSearch && (
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <AiBadge label="Curated AI" />
              <h2 className="font-heading text-lg font-bold text-ink">
                {recs.reason}
              </h2>
            </div>
            <AiFeedbackButtons traceId={recs.traceId} />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recs.movies.map((m) => (
              <Link
                key={m.id}
                href={`/movies/${m.slug}`}
                onMouseEnter={() => handlePrefetchMovie(m.slug)}
                className="group block"
              >
                <Card className="flex items-center gap-3.5 p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-brand/50">
                  <div className="relative h-20 w-14 shrink-0 overflow-hidden rounded-control bg-elevated">
                    <CinematicImage
                      src={m.posterUrl}
                      alt={m.title}
                      fill
                      className="object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-heading text-sm font-bold text-ink group-hover:text-brand">
                      {m.title}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-secondary">
                      {m.language} • {formatRuntime(m.durationMins)}
                    </p>
                    <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-brand-ink">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                      {m.ratingCount > 0 ? m.ratingAvg.toFixed(1) : 'Premiere'}
                    </span>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Hero Quick Trailer Modal */}
      {trailerUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Official Movie Trailer"
        >
          <div className="relative w-full max-w-3xl overflow-hidden rounded-card border border-subtle bg-surface shadow-card">
            <div className="flex items-center justify-between border-b border-subtle px-4 py-3">
              <p className="font-heading text-sm font-bold text-ink">
                Official Trailer
              </p>
              <button
                type="button"
                aria-label="Close trailer modal"
                onClick={() => setTrailerUrl(null)}
                className="rounded-lg p-1 text-ink-secondary hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="aspect-video w-full bg-black">
              <iframe
                src={trailerUrl}
                title="Movie Trailer"
                className="h-full w-full"
                allow="autoplay; encrypted-media"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
