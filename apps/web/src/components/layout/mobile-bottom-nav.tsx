'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Calendar, Film, Heart, Ticket, User } from 'lucide-react';
import { cn } from '@/lib/utils';

export function MobileBottomNav() {
  const pathname = usePathname();

  const items = [
    { href: '/', label: 'Movies', icon: Film, match: (p: string) => p === '/' },
    {
      href: '/showtimes',
      label: 'Shows',
      icon: Calendar,
      match: (p: string) => p.startsWith('/showtimes'),
    },
    {
      href: '/bookings',
      label: 'Tickets',
      icon: Ticket,
      match: (p: string) => p.startsWith('/bookings'),
    },
    {
      href: '/wishlist',
      label: 'Saved',
      icon: Heart,
      match: (p: string) => p.startsWith('/wishlist'),
    },
    {
      href: '/profile',
      label: 'Profile',
      icon: User,
      match: (p: string) => p.startsWith('/profile'),
    },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-subtle bg-surface/95 px-2 py-1.5 backdrop-blur-xl md:hidden"
    >
      <div className="mx-auto flex max-w-md items-center justify-around">
        {items.map((item) => {
          const active = item.match(pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex flex-col items-center gap-0.5 rounded-control px-3 py-1.5 text-[11px] font-semibold transition-colors',
                active ? 'text-brand' : 'text-ink-secondary hover:text-ink',
              )}
            >
              <item.icon className="h-4 w-4" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
