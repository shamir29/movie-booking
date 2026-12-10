import React, { Suspense } from 'react';
import { Skeleton } from '@/components/ui/primitives';
import {
  GenreItem,
  HomeClient,
  LivePulseResponse,
  MovieItem,
} from '@/components/home-client';

export const dynamic = 'force-dynamic';

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

async function fetchJson<T>(path: string): Promise<T | undefined> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return undefined;
    return (await res.json()) as T;
  } catch {
    return undefined;
  }
}

export default async function HomePage() {
  const [initialMovies, initialGenres, initialPulse] = await Promise.all([
    fetchJson<MovieItem[]>('/movies?status=NOW_SHOWING'),
    fetchJson<GenreItem[]>('/movies/meta/genres'),
    fetchJson<LivePulseResponse>('/movies/meta/live-pulse'),
  ]);

  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <Skeleton className="h-72 w-full" />
        </div>
      }
    >
      <HomeClient
        initialMovies={initialMovies}
        initialGenres={initialGenres}
        initialPulse={initialPulse}
      />
    </Suspense>
  );
}
