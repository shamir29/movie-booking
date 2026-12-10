'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Building2, Calendar, MapPin, Sparkles } from 'lucide-react';
import { api } from '@/lib/api';
import { useAppStore } from '@/store/useAppStore';
import { Badge, Card, Skeleton } from '@/components/ui/primitives';
import { Button } from '@/components/ui/button';

interface PublicTheatre {
  id: string;
  name: string;
  city: string;
  address: string;
  state: string;
  pincode: string;
  screens?: { id: string; name: string; totalSeats: number }[];
}

export default function TheatresPage() {
  const city = useAppStore((s) => s.city);

  const { data: theatres, isLoading, isError, refetch } = useQuery({
    queryKey: ['public-theatres', city],
    queryFn: ({ signal }) =>
      api.get<PublicTheatre[]>(
        `/theatres?city=${encodeURIComponent(city)}`,
        signal,
      ),
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 pb-20 sm:px-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand">
            <Building2 className="h-3.5 w-3.5" />
            Partner Cinema Network
          </span>
          <h1 className="mt-1 font-display text-3xl font-bold text-ink">
            Theatres in {city}
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Explore IMAX Laser, Dolby Atmos, and multiplex screens near you with instant M-Ticket QR entry.
          </p>
        </div>
        <Link href="/showtimes">
          <Button variant="outline" className="gap-2">
            <Calendar className="h-4 w-4" />
            View All Showtimes
          </Button>
        </Link>
      </div>

      {isLoading ? (
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : isError ? (
        <Card className="mt-8 p-10 text-center">
          <p className="text-sm text-ink-secondary">
            Unable to load theatres in {city} right now.
          </p>
          <Button size="sm" variant="outline" onClick={() => void refetch()} className="mt-3">
            Retry
          </Button>
        </Card>
      ) : !theatres || theatres.length === 0 ? (
        <Card className="mt-8 p-12 text-center">
          <Building2 className="mx-auto h-10 w-10 text-brand" />
          <h2 className="mt-3 text-lg font-bold text-ink">
            No theatres listed in {city}
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Switch your city in the top navigation bar to explore nearby cinemas.
          </p>
        </Card>
      ) : (
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {theatres.map((theatre) => (
            <Card key={theatre.id} className="flex flex-col justify-between rounded-3xl p-6">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-display text-xl font-bold text-ink">
                    {theatre.name}
                  </h2>
                  <Badge variant="emerald">M-Ticket QR</Badge>
                </div>
                <p className="mt-1.5 flex items-center gap-1.5 text-sm text-ink-secondary">
                  <MapPin className="h-4 w-4 shrink-0 text-brand" />
                  {theatre.address}, {theatre.city}, {theatre.state} — {theatre.pincode}
                </p>

                <div className="mt-4 flex flex-wrap gap-2">
                  <Badge>Dolby Atmos</Badge>
                  <Badge variant="amber">Recliner Lounge</Badge>
                  {theatre.screens?.map((scr) => (
                    <Badge key={scr.id} variant="slate">
                      {scr.name} ({scr.totalSeats} seats)
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-subtle pt-4">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
                  <Sparkles className="h-3.5 w-3.5 text-brand" />
                  Live seat sync active
                </span>
                <Link href="/showtimes">
                  <Button size="sm">Browse Showtimes</Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}