import * as React from 'react';
import { cn } from '@/lib/utils';

export function Badge({
  className,
  variant = 'default',
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  variant?: 'default' | 'rose' | 'amber' | 'emerald' | 'slate';
}) {
  const styles = {
    default: 'bg-elevated text-ink-secondary border-subtle',
    rose: 'bg-violet/20 text-violet-ink border-violet/40',
    amber: 'bg-brand/15 text-gold-ink border-brand/40',
    emerald: 'bg-semantic-success/15 text-semantic-success border-semantic-success/35',
    slate: 'bg-elevated text-ink-secondary border-subtle',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        styles[variant],
        className,
      )}
      {...props}
    />
  );
}

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'border-gradient-glass rounded-card backdrop-blur-md',
        className,
      )}
      {...props}
    />
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'animate-pulse rounded-control bg-elevated',
        className,
      )}
    />
  );
}
