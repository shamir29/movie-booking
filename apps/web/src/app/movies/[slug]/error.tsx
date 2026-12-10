'use client';

import React from 'react';
import { RouteErrorState } from '@/components/ui/route-error-state';

export default function MovieDetailsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteErrorState error={error} reset={reset} title="Unable to load movie details" />;
}