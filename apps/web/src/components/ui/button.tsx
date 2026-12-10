'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', onPointerMove, onPointerLeave, children, ...props }, ref) => {
    const innerRef = React.useRef<HTMLButtonElement | null>(null);

    const setRefs = (node: HTMLButtonElement | null) => {
      innerRef.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) (ref as React.MutableRefObject<HTMLButtonElement | null>).current = node;
    };

    const handleMove = (e: React.PointerEvent<HTMLButtonElement>) => {
      onPointerMove?.(e);
      if (
        e.pointerType !== 'mouse' ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        !innerRef.current
      ) {
        return;
      }
      const rect = innerRef.current.getBoundingClientRect();
      const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.08;
      const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.08;
      innerRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    };

    const handleLeave = (e: React.PointerEvent<HTMLButtonElement>) => {
      onPointerLeave?.(e);
      if (innerRef.current) {
        innerRef.current.style.transform = 'translate3d(0, 0, 0)';
      }
    };

    const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
      primary:
        'bg-gold-gradient text-brand-foreground hover:brightness-105 shadow-glow',
      secondary:
        'bg-elevated text-ink hover:bg-subtle border border-brand/25',
      outline:
        'border border-subtle bg-surface/60 text-ink hover:border-brand/50 hover:bg-elevated',
      ghost:
        'bg-transparent text-ink-secondary hover:bg-elevated/70 hover:text-ink',
      danger:
        'bg-semantic-danger/20 border border-semantic-danger/50 text-semantic-danger hover:bg-semantic-danger/30',
    };
    const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
      sm: 'h-8 px-3 text-xs rounded-control',
      md: 'h-10 px-4 text-sm rounded-control',
      lg: 'h-12 px-6 text-base rounded-control',
    };

    return (
      <button
        ref={setRefs}
        onPointerMove={handleMove}
        onPointerLeave={handleLeave}
        className={cn(
          'relative inline-flex items-center justify-center gap-2 overflow-hidden font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:pointer-events-none disabled:opacity-50 active:scale-[0.97]',
          variants[variant],
          sizes[size],
          className,
        )}
        {...props}
      >
        {children}
      </button>
    );
  },
);
Button.displayName = 'Button';
