'use client';

import React, { useState } from 'react';
import { Sparkles, ThumbsDown, ThumbsUp } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

export function AiBadge({ label = 'AI' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold/15 px-2 py-0.5 text-[11px] font-bold tracking-wide text-gold-ink">
      <Sparkles className="h-3 w-3" />
      {label}
    </span>
  );
}

export function AiFeedbackButtons({
  traceId,
  className,
}: {
  traceId?: string;
  className?: string;
}) {
  const [rating, setRating] = useState<1 | -1 | null>(null);

  if (!traceId) return null;

  const submit = async (val: 1 | -1) => {
    setRating(val);
    try {
      await api.post('/ai/feedback', { traceId, rating: val });
      toast.success('Thanks for rating CineVerse AI');
    } catch {
      // ignore
    }
  };

  return (
    <div className={cn('inline-flex items-center gap-1.5 text-xs', className)}>
      <span className="mr-1 text-[11px] text-ink-muted">Helpful?</span>
      <button
        type="button"
        aria-label="Thumbs up"
        onClick={() => submit(1)}
        className={cn(
          'flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg border p-1.5 transition-colors',
          rating === 1
            ? 'border-semantic-success/50 bg-semantic-success/15 text-semantic-success'
            : 'border-subtle text-ink-muted hover:text-ink',
        )}
      >
        <ThumbsUp className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        aria-label="Thumbs down"
        onClick={() => submit(-1)}
        className={cn(
          'flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg border p-1.5 transition-colors',
          rating === -1
            ? 'border-semantic-danger/50 bg-semantic-danger/15 text-semantic-danger'
            : 'border-subtle text-ink-muted hover:text-ink',
        )}
      >
        <ThumbsDown className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
