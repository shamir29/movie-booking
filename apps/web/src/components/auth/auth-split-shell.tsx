'use client';

import React from 'react';
import { LumoraLogo } from '@/components/brand/lumora-logo';

export function AuthSplitShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-[calc(100vh-8rem)] max-w-6xl items-center justify-center px-4 py-10 sm:px-6">
      <div className="border-gradient-glass w-full max-w-md rounded-card p-7 sm:p-8">
        <div className="mb-6 flex flex-col items-start gap-4">
          <LumoraLogo showTagline />
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
              {title}
            </h1>
            <p className="text-sm text-ink-secondary">{subtitle}</p>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}