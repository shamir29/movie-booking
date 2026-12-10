'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, MailCheck, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { useAppStore } from '@/store/useAppStore';
import { AuthSplitShell } from '@/components/auth/auth-split-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/form-field';

const tokenSchema = z.object({
  token: z.string().trim().min(10, 'Enter a valid verification token'),
});

function VerifyContent() {
  const params = useSearchParams();
  const { user } = useAppStore();
  const urlToken = params.get('token');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>(
    urlToken ? 'loading' : 'idle',
  );

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ token: string }>({
    resolver: zodResolver(tokenSchema),
    defaultValues: { token: urlToken || '' },
  });

  const verify = async (tokenValue: string) => {
    setStatus('loading');
    try {
      await api.get(`/auth/verify-email?token=${encodeURIComponent(tokenValue)}`);
      setStatus('success');
      toast.success('Email verified!');
    } catch (err) {
      setStatus('error');
      toast.error(err instanceof ApiError ? err.message : 'Invalid token');
    }
  };

  useEffect(() => {
    if (urlToken) {
      verify(urlToken);
    }
  }, [urlToken]);

  const handleResend = async () => {
    try {
      const res = await api.post<{ message: string; verificationToken?: string }>(
        '/auth/resend-verification',
      );
      toast.success(res.message);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Sign in to resend');
    }
  };

  return (
    <AuthSplitShell
      title="Email Verification"
      subtitle="Confirm your email address to unlock instant ticket delivery."
    >
      {status === 'loading' && (
        <p className="py-4 text-sm text-ink-secondary">Verifying your token...</p>
      )}
      {status === 'success' && (
        <div className="space-y-4 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-semantic-success" />
          <p className="text-base font-semibold text-ink">
            Your email is verified!
          </p>
          <Link href="/" className="block">
            <Button className="w-full">Continue to Lumora</Button>
          </Link>
        </div>
      )}
      {(status === 'idle' || status === 'error') && (
        <div className="space-y-4">
          {status === 'error' && (
            <div className="flex items-center gap-2 rounded-control border border-semantic-danger/40 bg-semantic-danger/10 p-3 text-xs text-semantic-danger">
              <XCircle className="h-4 w-4 shrink-0" />
              Token was invalid or expired. Paste a fresh token or resend below.
            </div>
          )}
          <form
            onSubmit={handleSubmit((v) => verify(v.token))}
            noValidate
            className="space-y-4"
          >
            <FormField
              id="verify-token"
              label="Verification Token"
              error={errors.token?.message}
            >
              <Input
                id="verify-token"
                aria-invalid={Boolean(errors.token)}
                placeholder="Paste token from email"
                {...register('token')}
              />
            </FormField>
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              <MailCheck className="h-4 w-4" />
              Verify Token
            </Button>
          </form>
          {user && (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={handleResend}
            >
              Resend Verification Email
            </Button>
          )}
        </div>
      )}
    </AuthSplitShell>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-ink-secondary">Loading...</div>}>
      <VerifyContent />
    </Suspense>
  );
}
