'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button } from './button';

export function RouteErrorState({
  error,
  reset,
  title = 'Unable to load this section',
}: {
  error: Error & { digest?: string };
  reset: () => void;
  title?: string;
}) {
  useEffect(() => {
    console.error('[RouteErrorBoundary]', error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[55vh] max-w-xl flex-col items-center justify-center px-4 py-12 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-semantic-danger/10 text-rose-ink">
        <AlertTriangle className="h-7 w-7" />
      </div>
      <h2 className="mt-4 font-display text-2xl font-bold text-ink">{title}</h2>
      <p className="mt-2 text-sm text-ink-secondary">
        {error.message || 'An unexpected error occurred while loading this page.'}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button onClick={reset} className="gap-2">
          <RotateCcw className="h-4 w-4" />
          Try Again
        </Button>
        <Link href="/">
          <Button variant="outline">Back to Home</Button>
        </Link>
      </div>
    </div>
  );
}