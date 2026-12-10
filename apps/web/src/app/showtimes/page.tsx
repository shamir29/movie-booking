'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Calendar, Clock, Film, MapPin } from 'lucide-react';
import { api } from '@/lib/api';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatShowTime, toLocalDateIso } from '@/lib/utils';
import { Badge, Card, Skeleton } from '@/components/ui/primitives';
import { CinematicImage } from '@/components/ui/cinematic-image';

interface CityShowGroup {
  movie: {
    id: string;
    title: string;
    slug: string;
    posterUrl: string;
    durationMins: number;
    language: string;
    certification: string;
  };
  theatres: {
    theatre: { id: string; name: string; city: string; address: string };
    shows: {
      id: string;
      startTime: string;
      format: string;
      screenName: string;
      totalSeats: number;
      bookedSeats: number;
      priceRegular: number;
    }[];
  }[];
}

function ShowtimesContent() {
  const { city } = useAppStore();
  const pathname = usePathname();
  const searchParams = useSearchParams();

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

  const handleDateChange = (iso: string) => {
    setSelectedDate(iso);
    window.history.replaceState(null, '', `${pathname}?date=${iso}`);
  };

  const { data: movieShows, isLoading, isError, refetch } = useQuery({
    queryKey: ['shows-by-city', city, selectedDate],
    queryFn: () =>
      api.get<CityShowGroup[]>(
        `/shows/by-city?city=${encodeURIComponent(city)}&date=${selectedDate}`,
      ),
    refetchInterval: 20000,
  });

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">
            Showtimes in {city}
          </h1>
          <p className="text-sm text-ink-secondary">
            All private and public screenings playing across {city}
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
              <span>{d.day}</span>
              <span className="text-base font-bold">{d.num}</span>
              <span>{d.month}</span>
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : isError ? (
        <Card className="p-10 text-center">
          <p className="text-sm text-semantic-danger">
            Could not load showtimes.
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-3 rounded-control bg-gold-gradient px-4 py-2 text-xs font-semibold text-brand-foreground"
          >
            Retry
          </button>
        </Card>
      ) : movieShows && movieShows.length > 0 ? (
        <div className="space-y-5">
          {movieShows.map(({ movie, theatres }) => (
            <Card key={movie.id} className="p-5">
              <div className="flex flex-col gap-5 md:flex-row">
                <Link
                  href={`/movies/${movie.slug}`}
                  className="flex shrink-0 items-start gap-4 md:w-64"
                >
                  <div className="relative h-28 w-20 shrink-0 overflow-hidden rounded-control bg-elevated">
                    <CinematicImage
                      src={movie.posterUrl}
                      alt={movie.title}
                      fill
                      className="object-cover"
                    />
                  </div>
                  <div>
                    <h2 className="font-heading font-bold text-ink hover:text-brand">
                      {movie.title}
                    </h2>
                    <p className="mt-1 flex items-center gap-1 text-xs text-ink-secondary">
                      <Clock className="h-3 w-3" />
                      {movie.durationMins}m • {movie.language}
                    </p>
                    <Badge variant="slate" className="mt-2">
                      {movie.certification}
                    </Badge>
                  </div>
                </Link>

                <div className="flex-1 space-y-4 border-t border-subtle pt-4 md:border-l md:border-t-0 md:pl-5 md:pt-0">
                  {theatres.map((g) => (
                    <div key={g.theatre.id} className="space-y-2">
                      <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                        <MapPin className="h-3.5 w-3.5 text-brand" />
                        {g.theatre.name}
                      </p>
                      <div className="flex flex-wrap gap-2.5">
                        {g.shows.map((show) => {
                          const available = Math.max(0, show.totalSeats - show.bookedSeats);
                          const fillPct = show.totalSeats
                            ? Math.round((show.bookedSeats / show.totalSeats) * 100)
                            : 0;
                          const isFillingFast = fillPct >= 15 || available <= 24;
                          return (
                            <Link
                              key={show.id}
                              href={`/shows/${show.id}/seats`}
                              className="group min-w-[122px] rounded-control border border-subtle bg-elevated px-3.5 py-2 text-center transition-all hover:-translate-y-0.5 hover:border-brand hover:bg-brand/15"
                            >
                              <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-semantic-success group-hover:text-brand">
                                <span>{formatShowTime(show.startTime)}</span>
                                {isFillingFast && (
                                  <span className="h-1.5 w-1.5 rounded-full bg-semantic-warning" aria-hidden="true" />
                                )}
                              </div>
                              <div className="text-[10px] text-ink-secondary">
                                {show.format} • {formatINR(show.priceRegular)}
                              </div>
                              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-surface">
                                <div
                                  className={`h-full rounded-full ${
                                    fillPct >= 65
                                      ? 'bg-semantic-danger'
                                      : isFillingFast
                                        ? 'bg-semantic-warning'
                                        : 'bg-semantic-success'
                                  }`}
                                  style={{ width: `${Math.max(8, fillPct)}%` }}
                                />
                              </div>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="p-12 text-center text-ink-secondary">
          <Film className="mx-auto h-10 w-10 text-brand" />
          <p className="mt-2">
            <Calendar className="mr-1 inline h-4 w-4" />
            No showtimes found in {city} for {selectedDate}.
          </p>
        </Card>
      )}
    </div>
  );
}

export default function ShowtimesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          <Skeleton className="h-48 w-full" />
        </div>
      }
    >
      <ShowtimesContent />
    </Suspense>
  );
}
