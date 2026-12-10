'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  Building2,
  Eye,
  Heart,
  LocateFixed,
  LogOut,
  MapPin,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  Ticket,
  User,
  X,
} from 'lucide-react';
import { UserRole } from '@lumora/shared';
import { api } from '@/lib/api';
import { useAppStore } from '@/store/useAppStore';
import { LumoraLogo } from '@/components/brand/lumora-logo';
import { TryDemoModal } from '@/components/auth/try-demo-modal';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const DEFAULT_CITIES = [
  'Mumbai',
  'Bengaluru',
  'Delhi NCR',
  'Hyderabad',
  'Pune',
  'Chennai',
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { city, setCity, theme, setTheme, user, setUser } = useAppStore();
  const [mounted, setMounted] = useState(false);
  const [cityOpen, setCityOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const cityDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (
        cityDropdownRef.current &&
        !cityDropdownRef.current.contains(e.target as Node)
      ) {
        setCityOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCityOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const { data: cities } = useQuery({
    queryKey: ['cities'],
    queryFn: () => api.get<string[]>('/movies/meta/cities'),
  });

  const { data: notifications } = useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: () =>
      api.get<{ id: string; title: string; isRead: boolean }[]>('/notifications'),
    enabled: Boolean(user),
  });

  const unreadCount = notifications?.filter((n) => !n.isRead).length ?? 0;
  const availableCities = cities?.length ? cities : DEFAULT_CITIES;
  const displayCity = mounted ? city : 'Mumbai';

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout');
      setUser(null);
      toast.success('Signed out');
      router.push('/');
    } catch {
      toast.error('Failed to sign out');
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-subtle bg-canvas/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/">
            <LumoraLogo showTagline />
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            <Link
              href="/"
              className={cn(
                'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                pathname === '/'
                  ? 'bg-elevated text-ink'
                  : 'text-ink-secondary hover:text-ink',
              )}
            >
              Movies
            </Link>
            <Link
              href="/showtimes"
              className={cn(
                'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                pathname.startsWith('/showtimes')
                  ? 'bg-elevated text-ink'
                  : 'text-ink-secondary hover:text-ink',
              )}
            >
              Showtimes
            </Link>
            <Link
              href="/theatres"
              className={cn(
                'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                pathname.startsWith('/theatres')
                  ? 'bg-elevated text-ink'
                  : 'text-ink-secondary hover:text-ink',
              )}
            >
              Theatres
            </Link>
            <Link
              href="/offers"
              className={cn(
                'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                pathname.startsWith('/offers')
                  ? 'bg-elevated text-ink'
                  : 'text-ink-secondary hover:text-ink',
              )}
            >
              Offers
            </Link>
            {user && (
              <>
                <Link
                  href="/bookings"
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                    pathname.startsWith('/bookings')
                      ? 'bg-elevated text-ink'
                      : 'text-ink-secondary hover:text-ink',
                  )}
                >
                  My Tickets
                </Link>
                <Link
                  href="/wishlist"
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                    pathname.startsWith('/wishlist')
                      ? 'bg-elevated text-ink'
                      : 'text-ink-secondary hover:text-ink',
                  )}
                >
                  Wishlist
                </Link>
              </>
            )}
            {(user?.role === UserRole.THEATRE_ADMIN ||
              user?.role === UserRole.SUPER_ADMIN) && (
              <Link
                href="/theatre-admin"
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                  pathname.startsWith('/theatre-admin')
                    ? 'bg-brand/15 text-brand-ink'
                    : 'text-brand-ink/85 hover:text-brand-ink',
                )}
              >
                <Building2 className="h-4 w-4" />
                Theatre Studio
              </Link>
            )}
            {user?.role === UserRole.SUPER_ADMIN && (
              <Link
                href="/super-admin"
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                  pathname.startsWith('/super-admin')
                    ? 'bg-violet/15 text-violet-ink'
                    : 'text-violet-ink/85 hover:text-violet-ink',
                )}
              >
                <ShieldCheck className="h-4 w-4" />
                Admin
              </Link>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-3">
          {/* Theme Switcher */}
          <button
            type="button"
            onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
            aria-label={
              mounted && theme === 'dark'
                ? 'Switch to light theme'
                : 'Switch to dark theme'
            }
            title={
              mounted && theme === 'dark'
                ? 'Switch to Minimalist Light'
                : 'Switch to Obsidian Dark'
            }
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control border border-subtle bg-surface/85 text-ink-secondary transition-colors hover:border-brand/50 hover:text-brand"
          >
            {mounted && theme === 'dark' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          {/* City Selector */}
          <div className="relative" ref={cityDropdownRef}>
            <button
              type="button"
              aria-expanded={cityOpen}
              aria-label={`${displayCity} — change city`}
              onClick={() => setCityOpen((v) => !v)}
              className="flex items-center gap-1.5 rounded-control border border-subtle bg-surface/85 px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-brand/50 sm:px-3 sm:text-sm"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-brand" />
              <span className="max-w-[72px] truncate sm:max-w-none">{displayCity}</span>
            </button>
            {cityOpen && (
              <div className="absolute right-0 mt-2 w-52 rounded-card border border-subtle bg-surface p-1.5 shadow-card">
                <button
                  type="button"
                  onClick={() => {
                    if (typeof navigator === 'undefined' || !navigator.geolocation) {
                      toast.info('Location unavailable; pick a city below.');
                      return;
                    }
                    navigator.geolocation.getCurrentPosition(
                      (pos) => {
                        const { latitude, longitude } = pos.coords;
                        const coords: { name: string; lat: number; lon: number }[] = [
                          { name: 'Mumbai', lat: 19.076, lon: 72.8777 },
                          { name: 'Bengaluru', lat: 12.9716, lon: 77.5946 },
                          { name: 'Delhi NCR', lat: 28.6139, lon: 77.209 },
                          { name: 'Hyderabad', lat: 17.385, lon: 78.4867 },
                          { name: 'Pune', lat: 18.5204, lon: 73.8567 },
                          { name: 'Chennai', lat: 13.0827, lon: 80.2707 },
                        ];
                        let nearest = coords[0];
                        let bestDist = Infinity;
                        for (const c of coords) {
                          const d = Math.hypot(c.lat - latitude, c.lon - longitude);
                          if (d < bestDist) {
                            bestDist = d;
                            nearest = c;
                          }
                        }
                        setCity(nearest.name);
                        setCityOpen(false);
                        toast.success(`Location set to ${nearest.name}`);
                      },
                      () => {
                        toast.info('Location permission denied; select a city manually.');
                      },
                      { timeout: 5000 },
                    );
                  }}
                  className="mb-1 flex w-full items-center gap-2 rounded-control border-b border-subtle px-3 py-2 text-left text-xs font-semibold text-brand hover:bg-elevated"
                >
                  <LocateFixed className="h-3.5 w-3.5" />
                  Detect My Location
                </button>
                {availableCities.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setCity(c);
                      setCityOpen(false);
                    }}
                    className={cn(
                      'flex w-full items-center justify-between rounded-control px-3 py-2 text-left text-sm transition-colors',
                      displayCity === c
                        ? 'bg-brand/15 font-semibold text-brand-ink'
                        : 'text-ink-secondary hover:bg-elevated hover:text-ink',
                    )}
                  >
                    <span>{c}</span>
                    {displayCity === c && (
                      <span className="h-1.5 w-1.5 rounded-full bg-brand" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {user ? (
            <div className="flex items-center gap-2">
              <Link
                href="/bookings"
                title="Notifications & Tickets"
                aria-label="Notifications and Tickets"
                className="relative flex h-9 w-9 items-center justify-center rounded-control border border-subtle bg-surface/85 text-ink-secondary transition-colors hover:border-brand/50 hover:text-ink"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-semantic-danger text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </Link>
              <Link
                href="/profile"
                title="My Profile"
                className="flex items-center gap-2 rounded-control border border-subtle bg-surface/85 px-2.5 py-1.5 text-sm text-ink transition-colors hover:border-brand/50"
              >
                <User className="h-4 w-4 text-brand" />
                <span className="hidden max-w-[110px] truncate sm:inline">
                  {user.name.split(' ')[0]}
                </span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                aria-label="Sign out"
                className="hidden h-9 w-9 items-center justify-center rounded-control border border-subtle bg-surface/85 text-ink-secondary transition-colors hover:border-semantic-danger/50 hover:text-semantic-danger sm:flex"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDemoOpen(true)}
                className="gap-1.5 border-brand/35 text-brand hover:bg-brand/10"
              >
                <Eye className="h-3.5 w-3.5" />
                Try Demo
              </Button>
              <Link href="/login">
                <Button variant="ghost" size="sm">
                  Sign in
                </Button>
              </Link>
              <Link href="/signup">
                <Button size="sm">Get Started</Button>
              </Link>
            </div>
          )}

          <button
            type="button"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileOpen((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-control border border-subtle bg-surface/85 text-ink md:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-subtle bg-surface px-4 py-4 md:hidden">
          <div className="flex flex-col gap-1.5 text-sm">
            <Link
              href="/"
              className="rounded-lg px-3 py-2 text-ink-secondary hover:bg-elevated hover:text-ink"
            >
              Movies
            </Link>
            <Link
              href="/showtimes"
              className="rounded-lg px-3 py-2 text-ink-secondary hover:bg-elevated hover:text-ink"
            >
              Showtimes
            </Link>
            <Link
              href="/theatres"
              className="rounded-lg px-3 py-2 text-ink-secondary hover:bg-elevated hover:text-ink"
            >
              Theatres
            </Link>
            <Link
              href="/offers"
              className="rounded-lg px-3 py-2 text-ink-secondary hover:bg-elevated hover:text-ink"
            >
              Offers
            </Link>
            {user ? (
              <>
                <Link
                  href="/bookings"
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-ink-secondary hover:bg-elevated hover:text-ink"
                >
                  <Ticket className="h-4 w-4" />
                  My Tickets
                </Link>
                <Link
                  href="/wishlist"
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-ink-secondary hover:bg-elevated hover:text-ink"
                >
                  <Heart className="h-4 w-4" />
                  Wishlist
                </Link>
                {(user.role === UserRole.THEATRE_ADMIN ||
                  user.role === UserRole.SUPER_ADMIN) && (
                  <Link
                    href="/theatre-admin"
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-brand-ink hover:bg-elevated"
                  >
                    <Building2 className="h-4 w-4" />
                    Theatre Studio
                  </Link>
                )}
                {user.role === UserRole.SUPER_ADMIN && (
                  <Link
                    href="/super-admin"
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-violet-ink hover:bg-elevated"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Super Admin
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-left text-semantic-danger hover:bg-elevated"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              </>
            ) : (
              <div className="mt-2 flex flex-col gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setMobileOpen(false);
                    setDemoOpen(true);
                  }}
                  className="w-full gap-1.5 border-brand/35 text-brand"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Try Demo
                </Button>
                <div className="flex gap-2">
                  <Link href="/login" className="flex-1">
                    <Button variant="secondary" className="w-full" size="sm">
                      Sign in
                    </Button>
                  </Link>
                  <Link href="/signup" className="flex-1">
                    <Button className="w-full" size="sm">
                      Sign up
                    </Button>
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      <TryDemoModal open={demoOpen} onClose={() => setDemoOpen(false)} />
    </header>
  );
}
