import React from 'react';
import Link from 'next/link';
import { LumoraLogo } from '@/components/brand/lumora-logo';

export function Footer() {
  return (
    <footer className="mt-20 border-t border-subtle bg-canvas py-10 text-sm text-ink-muted">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
        <div className="flex items-center gap-3">
          <LumoraLogo />
          <span className="text-xs text-ink-muted">• Book • Watch • Enjoy</span>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-ink-secondary">
          <Link href="/" className="px-2 py-2 hover:text-ink">
            Movies
          </Link>
          <Link href="/showtimes" className="px-2 py-2 hover:text-ink">
            Showtimes
          </Link>
          <Link href="/bookings" className="px-2 py-2 hover:text-ink">
            My Tickets
          </Link>
          <Link href="/login" className="px-2 py-2 hover:text-ink">
            Partner Sign In
          </Link>
        </div>
      </div>
    </footer>
  );
}
