'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye } from 'lucide-react';
import { toast } from 'sonner';
import { SignupInput, signupSchema } from '@lumora/shared';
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

function SignupContent() {
  const router = useRouter();
  const params = useSearchParams();
  const redirectParam = params.get('redirect');
  const { setUser } = useAppStore();
  const [demoModalOpen, setDemoModalOpen] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SignupInput>({
    resolver: zodResolver(signupSchema),
    defaultValues: { name: '', email: '', phone: '', password: '' },
  });

  const onSubmit = async (values: SignupInput) => {
    try {
      const res = await api.post<{ user: UserSession; verificationToken?: string }>(
        '/auth/signup',
        {
          ...values,
          phone: values.phone?.trim() || undefined,
        },
      );
      setUser(res.user);
      toast.success('Account created! Check your inbox to verify your email.');
      const nextDest = safeRedirect(redirectParam, '/');
      router.push(
        res.verificationToken
          ? `/verify-email?token=${res.verificationToken}`
          : nextDest,
      );
    } catch (err) {
      applyApiErrors(err, setError);
      toast.error(err instanceof ApiError ? err.message : 'Signup failed');
    }
  };

  return (
    <AuthSplitShell
      title="Join the Screening"
      subtitle="Create your CineVerse account to reserve seats and receive digital M-Tickets."
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <FormField id="signup-name" label="Full Name" error={errors.name?.message}>
          <Input
            id="signup-name"
            autoComplete="name"
            aria-invalid={Boolean(errors.name)}
            placeholder="Aarav Sharma"
            {...register('name')}
          />
        </FormField>

        <FormField id="signup-email" label="Email" error={errors.email?.message}>
          <Input
            id="signup-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            aria-invalid={Boolean(errors.email)}
            placeholder="you@example.com"
            {...register('email')}
          />
        </FormField>

        <FormField
          id="signup-phone"
          label="Phone (optional)"
          error={errors.phone?.message}
        >
          <Input
            id="signup-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            aria-invalid={Boolean(errors.phone)}
            placeholder="+91 98765 43210"
            {...register('phone')}
          />
        </FormField>

        <FormField
          id="signup-password"
          label="Password"
          hint="8+ characters, 1 uppercase letter, and 1 number"
          error={errors.password?.message}
        >
          <Input
            id="signup-password"
            type="password"
            autoComplete="new-password"
            aria-invalid={Boolean(errors.password)}
            placeholder="••••••••"
            {...register('password')}
          />
        </FormField>

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Creating account...' : 'Create Account'}
        </Button>
      </form>

      <div className="mt-4">
        <a
          href={`${API_BASE_URL}/auth/google`}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-control border border-subtle bg-elevated text-sm font-medium text-ink hover:border-brand/50"
        >
          Continue with Google
        </a>
      </div>

      <div className="mt-5 flex flex-col items-center gap-2 text-center text-sm text-ink-secondary">
        <button
          type="button"
          onClick={() => setDemoModalOpen(true)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline"
        >
          <Eye className="h-3.5 w-3.5" />
          Try Demo without signing up
        </button>
        <p>
          Already a member?{' '}
          <Link
            href={
              redirectParam
                ? `/login?redirect=${encodeURIComponent(redirectParam)}`
                : '/login'
            }
            className="font-semibold text-brand hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>

      <TryDemoModal
        open={demoModalOpen}
        onClose={() => setDemoModalOpen(false)}
        redirectTo={redirectParam || undefined}
      />
    </AuthSplitShell>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-ink-secondary">Loading...</div>}>
      <SignupContent />
    </Suspense>
  );
}