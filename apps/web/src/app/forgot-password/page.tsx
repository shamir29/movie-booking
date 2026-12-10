'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { forgotPasswordSchema } from '@lumora/shared';
import { api, ApiError } from '@/lib/api';
import { AuthSplitShell } from '@/components/auth/auth-split-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/form-field';

export default function ForgotPasswordPage() {
  const [submitted, setSubmitted] = useState(false);
  const [devToken, setDevToken] = useState<string | undefined>();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ email: string }>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values: { email: string }) => {
    try {
      const res = await api.post<{ message: string; resetToken?: string }>(
        '/auth/forgot-password',
        values,
      );
      setSubmitted(true);
      setDevToken(res.resetToken);
      toast.success(res.message);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Request failed');
    }
  };

  return (
    <AuthSplitShell
      title="Reset Password"
      subtitle="Enter your email to receive a secure password reset link."
    >
      {submitted ? (
        <div className="space-y-4">
          <p className="rounded-control border border-semantic-success/40 bg-semantic-success/10 p-3.5 text-sm text-semantic-success">
            Reset instructions sent. Check your inbox.
          </p>
          {devToken && (
            <Link
              href={`/reset-password?token=${devToken}`}
              className="block text-sm font-semibold text-brand underline"
            >
              Open reset form (Dev shortcut)
            </Link>
          )}
          <Link href="/login" className="block text-xs text-ink-secondary hover:text-ink">
            Return to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <FormField id="forgot-email" label="Email" error={errors.email?.message}>
            <Input
              id="forgot-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              aria-invalid={Boolean(errors.email)}
              placeholder="you@example.com"
              {...register('email')}
            />
          </FormField>
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Sending...' : 'Send Reset Link'}
          </Button>
        </form>
      )}
    </AuthSplitShell>
  );
}
