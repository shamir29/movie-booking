'use client';

import React from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Heart, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { AuthGuard } from '@/components/auth-guard';
import { Button } from '@/components/ui/button';
import { Badge, Card, Skeleton } from '@/components/ui/primitives';
import { CinematicImage } from '@/components/ui/cinematic-image';

interface WishlistItem {
  id: string;
  movieId: string;
  movie: {
    id: string;
    title: string;
    slug: string;
    posterUrl: string;
    status: string;
    language: string;
    genres: { id: string; name: string }[];
  };
}

export default function WishlistPage() {
  const queryClient = useQueryClient();

  const { data: items, isLoading } = useQuery({
    queryKey: ['wishlist'],
    queryFn: () => api.get<WishlistItem[]>('/wishlist'),
  });

  const removeMutation = useMutation({
    mutationFn: (movieId: string) => api.post(`/wishlist/${movieId}/toggle`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wishlist'] });
      toast.success('Removed from saved list');
    },
  });

  return (
    <AuthGuard>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <h1 className="font-display text-3xl font-bold text-ink">
          Saved Screenings
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Get instant notifications when tickets open for your saved films.
        </p>

        {isLoading ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-3">
            <Skeleton className="h-72 w-full" />
            <Skeleton className="h-72 w-full" />
          </div>
        ) : !items || items.length === 0 ? (
          <Card className="mt-8 p-12 text-center">
            <Heart className="mx-auto h-10 w-10 text-brand" />
            <p className="mt-3 font-medium text-ink">Your saved list is empty.</p>
            <Link href="/" className="mt-4 inline-block">
              <Button size="sm">Discover Movies</Button>
            </Link>
          </Card>
        ) : (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {items.map((item) => (
              <Card key={item.id} className="overflow-hidden">
                <Link href={`/movies/${item.movie.slug}`} className="block relative aspect-[2/3] bg-elevated">
                  <CinematicImage
                    src={item.movie.posterUrl}
                    alt={item.movie.title}
                    fill
                    className="object-cover"
                  />
                </Link>
                <div className="space-y-2.5 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate font-heading font-bold text-ink">
                      {item.movie.title}
                    </h3>
                    <Badge variant="amber">{item.movie.status}</Badge>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={removeMutation.isPending}
                    className="w-full gap-1.5"
                    onClick={() => removeMutation.mutate(item.movieId)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AuthGuard>
  );
}
