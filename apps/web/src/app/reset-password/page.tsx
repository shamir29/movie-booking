'use client';

import React, { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { AuthSplitShell } from '@/components/auth/auth-split-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/form-field';

const resetFormSchema = z
  .object({
    token: z.string().min(10, 'Reset token is required'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Z]/, 'Include at least 1 uppercase letter')
      .regex(/[0-9]/, 'Include at least 1 number'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type ResetFormValues = z.infer<typeof resetFormSchema>;

function ResetForm() {
  const params = useSearchParams();
  const router = useRouter();
  const urlToken = params.get('token') || '';

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ResetFormValues>({
    resolver: zodResolver(resetFormSchema),
    defaultValues: { token: urlToken, password: '', confirmPassword: '' },
  });

  useEffect(() => {
    if (urlToken) setValue('token', urlToken);
  }, [urlToken, setValue]);

  const onSubmit = async (values: ResetFormValues) => {
    try {
      await api.post('/auth/reset-password', {
        token: values.token,
        password: values.password,
      });
      toast.success('Password updated! Please sign in.');
      router.push('/login');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Reset failed');
    }
  };

  return (
    <AuthSplitShell
      title="Set New Password"
      subtitle="Choose a strong password for your Lumora account."
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        {!urlToken && (
          <FormField id="reset-token" label="Reset Token" error={errors.token?.message}>
            <Input
              id="reset-token"
              aria-invalid={Boolean(errors.token)}
              placeholder="Paste reset token"
              {...register('token')}
            />
          </FormField>
        )}
        <FormField
          id="reset-password"
          label="New Password"
          error={errors.password?.message}
        >
          <Input
            id="reset-password"
            type="password"
            autoComplete="new-password"
            aria-invalid={Boolean(errors.password)}
            placeholder="••••••••"
            {...register('password')}
          />
        </FormField>
        <FormField
          id="reset-confirm"
          label="Confirm Password"
          error={errors.confirmPassword?.message}
        >
          <Input
            id="reset-confirm"
            type="password"
            autoComplete="new-password"
            aria-invalid={Boolean(errors.confirmPassword)}
            placeholder="••••••••"
            {...register('confirmPassword')}
          />
        </FormField>
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Updating...' : 'Update Password'}
        </Button>
      </form>
    </AuthSplitShell>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-ink-secondary">Loading...</div>}>
      <ResetForm />
    </Suspense>
  );
}
