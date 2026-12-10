'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, Lock, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { LoginInput, loginSchema } from '@lumora/shared';
import { api, API_BASE_URL, ApiError } from '@/lib/api';
import { applyApiErrors } from '@/lib/form-errors';
import { useAppStore, UserSession } from '@/store/useAppStore';
import { AuthSplitShell } from '@/components/auth/auth-split-shell';
import { TryDemoModal } from '@/components/auth/try-demo-modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/form-field';

function safeRedirect(target: string | null, fallback = '/'): string {
  if (!target) return fallback;
  return target.startsWith('/') && !target.startsWith('//') ? target : fallback;
}

function LoginContent() {
  const router = useRouter();
  const params = useSearchParams();
  const redirectParam = params.get('redirect');
  const oauthError = params.get('error');
  const { setUser } = useAppStore();
  const [demoModalOpen, setDemoModalOpen] = useState(false);

  useEffect(() => {
    if (oauthError === 'google_not_configured') {
      toast.info(
        'Google sign-in is not configured in this environment. Please use email/password or Try Demo.',
      );
    }
  }, [oauthError]);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values: LoginInput) => {
    try {
      const res = await api.post<{ user: UserSession }>('/auth/login', values);
      setUser(res.user);
      toast.success(`Welcome back, ${res.user.name}.`);
      router.push(safeRedirect(redirectParam, '/'));
    } catch (err) {
      applyApiErrors(err, setError);
      toast.error(err instanceof ApiError ? err.message : 'Sign in failed');
    }
  };

  return (
    <AuthSplitShell
      title="Sign In"
      subtitle="Sign in with your account to book tickets and access your passes."
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <FormField id="login-email" label="Email" error={errors.email?.message}>
          <div className="relative">
            <Mail className="absolute left-3.5 top-3.5 h-4 w-4 text-ink-secondary" />
            <Input
              id="login-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              aria-invalid={Boolean(errors.email)}
              placeholder="you@example.com"
              className="pl-10"
              {...register('email')}
            />
          </div>
        </FormField>

        <FormField
          id="login-password"
          label="Password"
          error={errors.password?.message}
        >
          <div className="relative">
            <Lock className="absolute left-3.5 top-3.5 h-4 w-4 text-ink-secondary" />
            <Input
              id="login-password"
              type="password"
              autoComplete="current-password"
              aria-invalid={Boolean(errors.password)}
              placeholder="••••••••"
              className="pl-10"
              {...register('password')}
            />
          </div>
          <div className="flex justify-end pt-1">
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-brand hover:underline"
            >
              Forgot password?
            </Link>
          </div>
        </FormField>

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in...' : 'Sign In'}
        </Button>
      </form>

      <div className="mt-4 space-y-2.5">
        <a
          href={`${API_BASE_URL}/auth/google`}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-control border border-subtle bg-elevated text-sm font-medium text-ink hover:border-brand/50"
        >
          Continue with Google
        </a>

        <Button
          type="button"
          variant="outline"
          onClick={() => setDemoModalOpen(true)}
          className="w-full gap-2 border-brand/35 text-brand hover:bg-brand/10"
        >
          <Eye className="h-4 w-4" />
          Try Demo
        </Button>
      </div>

      <p className="mt-5 text-center text-sm text-ink-secondary">
        New to CineVerse?{' '}
        <Link
          href={
            redirectParam
              ? `/signup?redirect=${encodeURIComponent(redirectParam)}`
              : '/signup'
          }
          className="font-semibold text-brand hover:underline"
        >
          Create an account
        </Link>
      </p>

      <TryDemoModal
        open={demoModalOpen}
        onClose={() => setDemoModalOpen(false)}
        redirectTo={redirectParam || undefined}
      />
    </AuthSplitShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-ink-secondary">Loading...</div>}>
      <LoginContent />
    </Suspense>
  );
}