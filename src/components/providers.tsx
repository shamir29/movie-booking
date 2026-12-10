'use client';

import React, { Component, ReactNode, useEffect, useState } from 'react';
import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { WifiOff } from 'lucide-react';
import { toast, Toaster } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { useAppStore, UserSession } from '@/store/useAppStore';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-canvas p-6 text-center">
          <h2 className="font-display text-2xl font-bold text-ink">
            Something went wrong
          </h2>
          <p className="mt-2 max-w-md text-sm text-ink-secondary">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded-control bg-gold-gradient px-5 py-2.5 text-sm font-semibold text-brand-foreground shadow-glow"
          >
            Reload Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const sync = () => setOffline(typeof navigator !== 'undefined' && !navigator.onLine);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-50 flex items-center justify-center gap-2 border-b border-amber-500/30 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-ink backdrop-blur-md"
    >
      <WifiOff className="h-3.5 w-3.5" />
      You appear to be offline. Live seat updates and checkout require an internet connection.
    </div>
  );
}

function AuthBootstrap() {
  const { setUser, setAuthChecked, theme } = useAppStore();

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(theme);
  }, [theme]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    api
      .get<{ user: UserSession | null; canRefresh: boolean }>(
        '/auth/session',
        controller.signal,
      )
      .then(async (session) => {
        if (!active) return;
        if (session.user) {
          setUser(session.user);
          return;
        }
        if (session.canRefresh) {
          try {
            const refreshed = await api.post<{ user: UserSession }>(
              '/auth/refresh',
              undefined,
              undefined,
              controller.signal,
            );
            if (active) setUser(refreshed.user);
            return;
          } catch {
            // refresh expired
          }
        }
        if (active) setUser(null);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setAuthChecked(true);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [setUser, setAuthChecked]);

  return null;
}

function notifyGlobalError(error: unknown) {
  if (error instanceof DOMException && error.name === 'AbortError') return;
  if (error instanceof ApiError) {
    if (error.status === 401) return;
    toast.error(error.message, { id: `api-err-${error.code || error.status}` });
    return;
  }
  if (error instanceof Error && error.message) {
    toast.error(error.message, { id: 'network-error' });
  }
}

export function Providers({ children }: { children: ReactNode }) {
  const theme = useAppStore((s) => s.theme);
  const [queryClient] = useState(
    () =>
      new QueryClient({
        queryCache: new QueryCache({
          onError: (error, query) => {
            if (query.meta?.silent) return;
            notifyGlobalError(error);
          },
        }),
        mutationCache: new MutationCache({
          onError: (error, _vars, _ctx, mutation) => {
            if (mutation.meta?.handlesError) return;
            if (error instanceof ApiError && error.status === 503) {
              notifyGlobalError(error);
            }
          },
        }),
        defaultOptions: {
          queries: {
            staleTime: 30 * 1000,
            refetchOnReconnect: true,
            retry: (failureCount, error) => {
              if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
                return false;
              }
              return failureCount < 2;
            },
          },
          mutations: {
            retry: false,
          },
        },
      }),
  );

  return (
    <AppErrorBoundary>
      <MotionConfig reducedMotion="user">
        <QueryClientProvider client={queryClient}>
          <AuthBootstrap />
          <OfflineBanner />
          {children}
          <Toaster
            theme={theme}
            position="top-right"
            richColors
            toastOptions={{
              className:
                'bg-surface-elevated border border-subtle text-ink shadow-elevated',
            }}
          />
        </QueryClientProvider>
      </MotionConfig>
    </AppErrorBoundary>
  );
}