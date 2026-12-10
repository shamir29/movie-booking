import * as React from 'react';
import { cn } from '@/lib/utils';

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, ...props }, ref) => {
    return (
      <input
        ref={ref}
        className={cn(
          'flex h-11 w-full rounded-control border border-subtle bg-elevated/80 px-3.5 py-2 text-sm text-ink placeholder:text-ink-secondary/60 transition-all focus:border-violet focus:bg-elevated focus:outline-none focus:ring-2 focus:ring-violet/35 aria-[invalid=true]:border-semantic-danger aria-[invalid=true]:ring-semantic-danger/25 disabled:cursor-not-allowed disabled:opacity-50',
          className,
        )}
        {...props}
      />
    );
  },
);
Input.displayName = 'Input';
