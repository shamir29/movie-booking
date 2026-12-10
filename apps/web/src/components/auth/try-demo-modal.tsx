'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Building2,
  Eye,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { UserRole } from '@lumora/shared';
import { api, ApiError } from '@/lib/api';
import { useAppStore, UserSession } from '@/store/useAppStore';
import { Button } from '@/components/ui/button';

interface DemoRoleOption {
  role: UserRole;
  title: string;
  badge: string;
  description: string;
  targetPath: string;
  icon: typeof User;
}

const DEMO_ROLES: DemoRoleOption[] = [
  {
    role: UserRole.USER,
    title: 'Patron (Movie Goer)',
    badge: 'USER',
    description:
      'Discover movies, pick live seats, apply coupons, pay via mock gateway, and inspect QR/PDF passes.',
    targetPath: '/',
    icon: User,
  },
  {
    role: UserRole.THEATRE_ADMIN,
    title: 'Theatre Manager',
    badge: 'THEATRE_ADMIN',
    description:
      'Manage theatres, design screen seat layouts, schedule showtimes, edit pricing, and scan QR passes.',
    targetPath: '/theatre-admin',
    icon: Building2,
  },
  {
    role: UserRole.SUPER_ADMIN,
    title: 'Platform Admin',
    badge: 'SUPER_ADMIN',
    description:
      'Inspect Recharts revenue telemetry, AI insights & anomaly radar, TMDB import, approvals, and refunds.',
    targetPath: '/super-admin',
    icon: ShieldCheck,
  },
];

export function TryDemoModal({
  open,
  onClose,
  redirectTo,
}: {
  open: boolean;
  onClose: () => void;
  redirectTo?: string;
}) {
  const router = useRouter();
  const { setUser } = useAppStore();
  const [loadingRole, setLoadingRole] = useState<UserRole | null>(null);

  if (!open) return null;

  const handleLaunchRole = async (opt: DemoRoleOption) => {
    setLoadingRole(opt.role);
    try {
      const res = await api.post<{ user: UserSession }>('/auth/demo', {
        role: opt.role,
      });
      setUser(res.user);
      toast.success(`Signed in as ${res.user.name}`);
      onClose();
      const safeDest =
        redirectTo && redirectTo.startsWith('/') && !redirectTo.startsWith('//')
          ? redirectTo
          : opt.targetPath;
      router.push(safeDest);
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : 'Unable to start demo session',
      );
    } finally {
      setLoadingRole(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="try-demo-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
    >
      <div className="relative w-full max-w-2xl rounded-3xl border border-subtle bg-surface p-6 shadow-elevated sm:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close demo inspector"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border border-subtle bg-surface-elevated text-ink-secondary hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand">
          <Eye className="h-4 w-4" />
          Try Demo
        </div>
        <h2
          id="try-demo-title"
          className="mt-2 font-display text-2xl font-bold text-ink"
        >
          Explore CineVerse Live
        </h2>
        <p className="mt-1.5 text-sm text-ink-secondary">
          Select a role below to sign in instantly and explore the platform — no manual signup required.
        </p>

        <div className="mt-6 grid gap-3.5">
          {DEMO_ROLES.map((opt) => {
            const Icon = opt.icon;
            const busy = loadingRole === opt.role;
            return (
              <div
                key={opt.role}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-subtle bg-surface-elevated/70 p-4 sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand/10 text-brand">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-heading text-sm font-bold text-ink">
                        {opt.title}
                      </h3>
                      <span className="rounded-full border border-subtle bg-surface px-2 py-0.5 font-mono text-[10px] font-semibold text-ink-secondary">
                        {opt.badge}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                      {opt.description}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={loadingRole !== null}
                  onClick={() => void handleLaunchRole(opt)}
                  className="shrink-0 gap-1.5 sm:min-w-[130px]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {busy ? 'Signing in...' : 'Try Demo'}
                </Button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}