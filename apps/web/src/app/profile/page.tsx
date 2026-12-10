'use client';

import React, { useEffect } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, MailWarning, User } from 'lucide-react';
import { toast } from 'sonner';
import { updateProfileSchema } from '@lumora/shared';
import { api, ApiError } from '@/lib/api';
import { useAppStore, UserSession } from '@/store/useAppStore';
import { AuthGuard } from '@/components/auth-guard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge, Card } from '@/components/ui/primitives';
import { FormField } from '@/components/ui/form-field';

const profileFormSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  phone: z
    .string()
    .trim()
    .refine((v) => v === '' || (v.length >= 7 && v.length <= 20), {
      message: 'Phone must be 7–20 characters',
    }),
  avatarUrl: z
    .string()
    .trim()
    .refine((v) => v === '' || z.string().url().safeParse(v).success, {
      message: 'Enter a valid image URL',
    }),
});

type ProfileFormValues = z.infer<typeof profileFormSchema>;

export default function ProfilePage() {
  const { setUser } = useAppStore();

  const { data: profile, refetch } = useQuery({
    queryKey: ['profile'],
    queryFn: () => api.get<UserSession>('/users/me'),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: { name: '', phone: '', avatarUrl: '' },
  });

  useEffect(() => {
    if (profile) {
      reset({
        name: profile.name,
        phone: profile.phone || '',
        avatarUrl: profile.avatarUrl || '',
      });
    }
  }, [profile, reset]);

  const updateMutation = useMutation({
    mutationFn: (values: ProfileFormValues) => {
      const payload = updateProfileSchema.parse({
        name: values.name,
        phone: values.phone || null,
        avatarUrl: values.avatarUrl || null,
      });
      return api.patch<UserSession>('/users/me', payload);
    },
    onSuccess: (updated) => {
      setUser(updated);
      refetch();
      toast.success('Profile updated!');
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Update failed');
    },
  });

  const handleResendVerification = async () => {
    try {
      const res = await api.post<{ message: string }>('/auth/resend-verification');
      toast.success(res.message);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to send');
    }
  };

  return (
    <AuthGuard>
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <Card className="p-7 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {profile?.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.name}
                  className="h-14 w-14 rounded-2xl border border-brand/40 object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-brand/30 bg-brand/15 text-brand">
                  <User className="h-7 w-7" />
                </div>
              )}
              <div>
                <h1 className="font-display text-2xl font-bold text-ink">
                  {profile?.name || 'Member Profile'}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink-secondary">
                  <span>{profile?.email}</span>
                  <Badge variant="amber">{profile?.role}</Badge>
                  {profile?.isEmailVerified ? (
                    <Badge variant="emerald" className="gap-1">
                      <CheckCircle2 className="h-3 w-3" />
                      Verified
                    </Badge>
                  ) : (
                    <Badge variant="rose" className="gap-1">
                      <MailWarning className="h-3 w-3" />
                      Unverified
                    </Badge>
                  )}
                </div>
              </div>
            </div>
            {profile && !profile.isEmailVerified && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={handleResendVerification}
              >
                Verify Email
              </Button>
            )}
          </div>

          <form
            onSubmit={handleSubmit((v) => updateMutation.mutateAsync(v))}
            noValidate
            className="mt-8 space-y-4"
          >
            <FormField id="profile-name" label="Full Name" error={errors.name?.message}>
              <Input
                id="profile-name"
                autoComplete="name"
                aria-invalid={Boolean(errors.name)}
                {...register('name')}
              />
            </FormField>

            <FormField
              id="profile-phone"
              label="Phone Number"
              error={errors.phone?.message}
            >
              <Input
                id="profile-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                aria-invalid={Boolean(errors.phone)}
                placeholder="+91 98765 43210"
                {...register('phone')}
              />
            </FormField>

            <FormField
              id="profile-avatar"
              label="Avatar URL (optional)"
              error={errors.avatarUrl?.message}
            >
              <Input
                id="profile-avatar"
                type="url"
                inputMode="url"
                aria-invalid={Boolean(errors.avatarUrl)}
                placeholder="https://..."
                {...register('avatarUrl')}
              />
            </FormField>

            <Button
              type="submit"
              disabled={isSubmitting || updateMutation.isPending}
            >
              {isSubmitting || updateMutation.isPending
                ? 'Saving...'
                : 'Save Changes'}
            </Button>
          </form>
        </Card>
      </div>
    </AuthGuard>
  );
}
