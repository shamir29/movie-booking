'use client';

import React, { ReactNode, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Eye, Lock, ShieldAlert } from 'lucide-react';
import { UserRole } from '@lumora/shared';
import { useAppStore } from '@/store/useAppStore';
import { Button } from '@/components/ui/button';
import { Card, Skeleton } from '@/components/ui/primitives';
import { TryDemoModal } from '@/components/auth/try-demo-modal';

export function AuthGuard({
  children,
  allowedRoles,
}: {
  children: ReactNode;
  allowedRoles?: UserRole[];
}) {
  const { user, authChecked } = useAppStore();
  const pathname = usePathname();
  const [demoOpen, setDemoOpen] = useState(false);

  if (!authChecked) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 px-4 py-12 sm:px-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (!user) {
    const loginHref = pathname
      ? `/login?redirect=${encodeURIComponent(pathname)}`
      : '/login';
    return (
      <>
        <div className="mx-auto flex min-h-[60vh] max-w-md items-center px-4">
          <Card className="w-full p-8 text-center">
            <Lock className="mx-auto h-10 w-10 text-brand" />
            <h1 className="mt-4 font-display text-xl font-bold text-ink">
              Sign in required to book &amp; continue
            </h1>
            <p className="mt-1.5 text-sm text-ink-secondary">
              Please sign in with your account to reserve seats, manage tickets, or access this page.
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <Link href={loginHref} className="w-full">
                <Button className="w-full">Sign In to Continue</Button>
              </Link>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDemoOpen(true)}
                className="w-full gap-2"
              >
                <Eye className="h-4 w-4 text-brand" />
                Try Demo
              </Button>
            </div>
          </Card>
        </div>
        <TryDemoModal
          open={demoOpen}
          onClose={() => setDemoOpen(false)}
          redirectTo={pathname || undefined}
        />
      </>
    );
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md items-center px-4">
        <Card className="w-full p-8 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-semantic-warning" />
          <h1 className="mt-4 font-display text-xl font-bold text-ink">
            Access Denied
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Your account role ({user.role}) does not have permission to view this area.
          </p>
          <Link href="/" className="mt-5 inline-block">
            <Button variant="secondary">Back to Home</Button>
          </Link>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}