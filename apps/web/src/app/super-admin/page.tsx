'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  Check,
  Film,
  Search,
  Sparkles,
  Tag,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  aiAdminQuerySchema,
  CouponDiscountType,
  MovieStatus,
  UserRole,
} from '@lumora/shared';
import { api, ApiError } from '@/lib/api';
import { formatINR } from '@/lib/utils';
import { AuthGuard } from '@/components/auth-guard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge, Card } from '@/components/ui/primitives';
import { FormField } from '@/components/ui/form-field';
import { AiBadge, AiFeedbackButtons } from '@/components/ai/ai-badge';

const manualMovieFormSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(150),
  synopsis: z.string().trim().min(10, 'Synopsis must be 10+ characters').max(3000),
  durationMins: z.coerce.number().int().min(30).max(400),
  language: z.string().trim().min(2),
  formatsCsv: z.string().trim().min(2),
  certification: z.string().trim().min(1).max(10),
  releaseDate: z.string().min(1, 'Release date is required'),
  posterUrl: z.string().url('Enter a valid poster URL'),
  trailerUrl: z
    .string()
    .trim()
    .refine((v) => v === '' || z.string().url().safeParse(v).success, {
      message: 'Enter a valid trailer URL',
    }),
  genreId: z.string().min(1, 'Select a genre'),
});

const couponFormSchema = z.object({
  code: z.string().trim().toUpperCase().min(3, 'Min 3 chars').max(24),
  description: z.string().trim().min(3, 'Enter description').max(200),
  discountType: z.nativeEnum(CouponDiscountType),
  discountValue: z.coerce.number().int().positive('Must be positive'),
  maxDiscountRupees: z.coerce.number().int().min(0).optional(),
  minOrderRupees: z.coerce.number().int().min(0),
  usageLimit: z.coerce.number().int().min(1).optional(),
  validDays: z.coerce.number().int().min(1).max(365),
});

interface AnalyticsOverview {
  kpis: {
    totalRevenuePaise: number;
    confirmedBookingsCount: number;
    cancelledBookingsCount: number;
    totalTicketsSold: number;
    totalUsers: number;
    totalTheatres: number;
    totalMovies: number;
  };
  topMovies: {
    movieId: string;
    title: string;
    revenuePaise: number;
    bookings: number;
    tickets: number;
  }[];
  dailyRevenue: { date: string; revenuePaise: number; bookings: number }[];
}

export default function SuperAdminPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<
    'analytics' | 'ai' | 'movies' | 'theatres' | 'coupons' | 'refunds'
  >('analytics');
  const [tmdbQuery, setTmdbQuery] = useState('');
  const [tmdbResults, setTmdbResults] = useState<
    { tmdbId: number; title: string; releaseDate: string; posterUrl: string }[]
  >([]);
  const [aiInsight, setAiInsight] = useState<{
    traceId: string;
    summary: string;
    chartData: { label: string; value: number }[];
  } | null>(null);

  const movieForm = useForm<z.infer<typeof manualMovieFormSchema>>({
    resolver: zodResolver(manualMovieFormSchema),
    defaultValues: {
      title: '',
      synopsis: '',
      durationMins: 140,
      language: 'English',
      formatsCsv: '2D, IMAX',
      certification: 'UA',
      releaseDate: new Date().toISOString().slice(0, 10),
      posterUrl: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=500',
      trailerUrl: '',
      genreId: '',
    },
  });

  const couponForm = useForm<z.infer<typeof couponFormSchema>>({
    resolver: zodResolver(couponFormSchema),
    defaultValues: {
      code: '',
      description: '',
      discountType: CouponDiscountType.FLAT,
      discountValue: 100,
      maxDiscountRupees: 0,
      minOrderRupees: 200,
      usageLimit: 100,
      validDays: 30,
    },
  });

  const aiForm = useForm<{ question: string }>({
    resolver: zodResolver(aiAdminQuerySchema),
    defaultValues: { question: 'Which show times underperform on weekdays?' },
  });

  const { data: genres } = useQuery({
    queryKey: ['genres'],
    queryFn: () =>
      api.get<{ id: string; name: string; slug: string }[]>('/movies/meta/genres'),
  });

  React.useEffect(() => {
    if (genres?.[0]?.id && !movieForm.getValues('genreId')) {
      movieForm.setValue('genreId', genres[0].id);
    }
  }, [genres, movieForm]);

  const { data: analytics } = useQuery({
    queryKey: ['admin-analytics'],
    queryFn: () => api.get<AnalyticsOverview>('/analytics/overview'),
    refetchInterval: 15000,
  });

  const { data: theatres } = useQuery({
    queryKey: ['admin-theatres'],
    queryFn: () =>
      api.get<
        {
          id: string;
          name: string;
          city: string;
          isApproved: boolean;
          owner: { name: string; email: string };
        }[]
      >('/admin/theatres'),
  });

  const { data: users } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () =>
      api.get<
        {
          id: string;
          name: string;
          email: string;
          role: UserRole;
          isActive: boolean;
        }[]
      >('/admin/users'),
  });

  const { data: coupons } = useQuery({
    queryKey: ['admin-coupons'],
    queryFn: () =>
      api.get<
        {
          id: string;
          code: string;
          description: string;
          usedCount: number;
          isActive: boolean;
        }[]
      >('/coupons'),
  });

  const { data: movies } = useQuery({
    queryKey: ['admin-movies-list'],
    queryFn: () =>
      api.get<{ id: string; title: string; status: MovieStatus }[]>('/movies'),
  });

  const { data: refunds } = useQuery({
    queryKey: ['admin-refunds'],
    queryFn: () =>
      api.get<
        {
          id: string;
          bookingCode: string;
          status: string;
          totalAmount: number;
          refundAmount: number;
          user: { name: string; email: string };
          show: { movie: { title: string } };
        }[]
      >('/admin/refunds'),
    enabled: tab === 'refunds',
  });

  const { data: anomaliesData } = useQuery({
    queryKey: ['admin-ai-anomalies'],
    queryFn: () =>
      api.get<{
        traceId: string;
        forecasts: {
          showId: string;
          movieTitle: string;
          theatreName: string;
          currentOccupancyPct: number;
          predictedOccupancyPct: number;
        }[];
        anomalies: {
          userId: string;
          email: string;
          severity: string;
          reason: string;
        }[];
      }>('/ai/admin/anomalies'),
    enabled: tab === 'ai',
  });

  const createMovie = useMutation({
    mutationFn: (values: z.infer<typeof manualMovieFormSchema>) =>
      api.post('/admin/movies', {
        title: values.title,
        synopsis: values.synopsis,
        durationMins: values.durationMins,
        language: values.language,
        formats: values.formatsCsv
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        certification: values.certification,
        releaseDate: new Date(values.releaseDate).toISOString(),
        posterUrl: values.posterUrl,
        trailerUrl: values.trailerUrl || undefined,
        status: MovieStatus.NOW_SHOWING,
        genreIds: [values.genreId],
        cast: [],
      }),
    onSuccess: () => {
      toast.success('Movie added to catalog!');
      movieForm.reset();
      queryClient.invalidateQueries({ queryKey: ['admin-movies-list'] });
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Failed'),
  });

  const approveTheatre = useMutation({
    mutationFn: ({ id, isApproved }: { id: string; isApproved: boolean }) =>
      api.patch(`/admin/theatres/${id}/approve`, { isApproved }),
    onSuccess: () => {
      toast.success('Theatre status updated');
      queryClient.invalidateQueries({ queryKey: ['admin-theatres'] });
    },
  });

  const moderateUser = useMutation({
    mutationFn: ({
      id,
      isActive,
      role,
    }: {
      id: string;
      isActive?: boolean;
      role?: UserRole;
    }) => api.patch(`/admin/users/${id}`, { isActive, role }),
    onSuccess: () => {
      toast.success('User permissions updated');
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
  });

  const searchTmdb = async () => {
    const res = await api.get<typeof tmdbResults>(
      `/admin/tmdb/search?q=${encodeURIComponent(tmdbQuery)}`,
    );
    setTmdbResults(res);
    if (res.length === 0) {
      toast.info('No TMDB results (set TMDB_API_KEY to enable live import)');
    }
  };

  const importTmdb = useMutation({
    mutationFn: (tmdbId: number) => api.post('/admin/tmdb/import', { tmdbId }),
    onSuccess: () => {
      toast.success('Movie imported from TMDB!');
      queryClient.invalidateQueries({ queryKey: ['admin-movies-list'] });
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Failed'),
  });

  const createCoupon = useMutation({
    mutationFn: (values: z.infer<typeof couponFormSchema>) => {
      const now = new Date();
      const later = new Date(
        now.getTime() + values.validDays * 24 * 60 * 60 * 1000,
      );
      return api.post('/coupons', {
        code: values.code,
        description: values.description,
        discountType: values.discountType,
        discountValue:
          values.discountType === CouponDiscountType.PERCENTAGE
            ? Math.min(100, values.discountValue)
            : values.discountValue * 100,
        maxDiscount: values.maxDiscountRupees
          ? values.maxDiscountRupees * 100
          : null,
        minOrderAmount: values.minOrderRupees * 100,
        usageLimit: values.usageLimit || null,
        validFrom: now.toISOString(),
        validUntil: later.toISOString(),
      });
    },
    onSuccess: () => {
      toast.success('Coupon created!');
      couponForm.reset();
      queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Failed'),
  });

  const toggleCoupon = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      api.patch(`/coupons/${id}/toggle`, { isActive }),
    onSuccess: () => {
      toast.success('Coupon updated');
      queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
    },
  });

  const updateMovieStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: MovieStatus }) =>
      api.patch(`/admin/movies/${id}/status`, { status }),
    onSuccess: () => {
      toast.success('Movie status updated');
      queryClient.invalidateQueries({ queryKey: ['admin-movies-list'] });
    },
  });

  const processRefund = useMutation({
    mutationFn: (bookingId: string) =>
      api.post(`/admin/refunds/${bookingId}/process`, {
        reason: 'Approved by Super Admin',
      }),
    onSuccess: () => {
      toast.success('Refund processed');
      queryClient.invalidateQueries({ queryKey: ['admin-refunds'] });
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Failed'),
  });

  const askAiInsights = useMutation({
    mutationFn: (values: { question: string }) =>
      api.post<NonNullable<typeof aiInsight>>('/ai/admin/insights', values),
    onSuccess: (res) => setAiInsight(res),
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Failed'),
  });

  const chartSeries = (analytics?.dailyRevenue || []).map((d) => ({
    date: d.date.slice(5),
    revenueRupees: Math.round(d.revenuePaise / 100),
    bookings: d.bookings,
  }));

  return (
    <AuthGuard allowedRoles={[UserRole.SUPER_ADMIN]}>
      <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-3xl font-bold text-ink">
                Executive Command Console
              </h1>
              <Badge variant="emerald" className="gap-1.5 text-[11px]">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-semantic-success" />
                Live 15s Sync
              </Badge>
            </div>
            <p className="text-sm text-ink-secondary">
              Recharts telemetry, AI operations radar, catalog CRUD, approvals & refunds
            </p>
          </div>
          <div className="inline-flex flex-wrap rounded-control border border-subtle bg-surface p-1">
            {[
              { id: 'analytics', label: 'Analytics', icon: BarChart3 },
              { id: 'ai', label: 'AI Insights', icon: Sparkles },
              { id: 'movies', label: 'Movies & TMDB', icon: Film },
              { id: 'theatres', label: 'Theatres & Users', icon: Building2 },
              { id: 'coupons', label: 'Coupons', icon: Tag },
              { id: 'refunds', label: 'Refunds', icon: Check },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold sm:text-sm ${
                  tab === item.id
                    ? 'bg-gold-gradient text-brand-foreground'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {tab === 'analytics' && analytics && (
          <div className="space-y-8">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Card className="p-5">
                <p className="text-xs text-ink-secondary">Gross Revenue</p>
                <p className="mt-2 text-2xl font-bold text-brand">
                  {formatINR(analytics.kpis.totalRevenuePaise)}
                </p>
              </Card>
              <Card className="p-5">
                <p className="text-xs text-ink-secondary">Confirmed Bookings</p>
                <p className="mt-2 text-2xl font-bold text-ink">
                  {analytics.kpis.confirmedBookingsCount}
                </p>
              </Card>
              <Card className="p-5">
                <p className="text-xs text-ink-secondary">Tickets Issued</p>
                <p className="mt-2 text-2xl font-bold text-semantic-success">
                  {analytics.kpis.totalTicketsSold}
                </p>
              </Card>
              <Card className="p-5">
                <p className="text-xs text-ink-secondary">Registered Members</p>
                <p className="mt-2 text-2xl font-bold text-violet-ink">
                  {analytics.kpis.totalUsers}
                </p>
              </Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="p-6">
                <h2 className="mb-4 font-heading text-lg font-bold text-ink">
                  7-Day Revenue (₹)
                </h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartSeries}>
                      <defs>
                        <linearGradient id="goldArea" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="rgb(var(--brand-primary))" stopOpacity={0.42} />
                          <stop offset="95%" stopColor="rgb(var(--brand-primary))" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <XAxis dataKey="date" stroke="rgb(var(--text-ink-secondary))" fontSize={11} />
                      <YAxis stroke="rgb(var(--text-ink-secondary))" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'rgb(var(--bg-surface))',
                          borderColor: 'rgb(var(--border-subtle))',
                          borderRadius: '12px',
                          color: 'rgb(var(--text-ink))',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="revenueRupees"
                        stroke="rgb(var(--brand-primary))"
                        strokeWidth={2.5}
                        fill="url(#goldArea)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card className="p-6">
                <h2 className="mb-4 font-heading text-lg font-bold text-ink">
                  Top Screenings by Revenue
                </h2>
                {analytics.topMovies.length === 0 ? (
                  <p className="text-sm text-ink-secondary">
                    Confirm a booking to populate movie revenue charts.
                  </p>
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={analytics.topMovies.map((m) => ({
                          name: m.title.slice(0, 14),
                          revenue: Math.round(m.revenuePaise / 100),
                        }))}
                      >
                        <XAxis dataKey="name" stroke="rgb(var(--text-ink-secondary))" fontSize={11} />
                        <YAxis stroke="rgb(var(--text-ink-secondary))" fontSize={11} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: 'rgb(var(--bg-surface))',
                            borderColor: 'rgb(var(--border-subtle))',
                            borderRadius: '12px',
                            color: 'rgb(var(--text-ink))',
                          }}
                        />
                        <Bar dataKey="revenue" fill="rgb(var(--violet-accent))" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Card>
            </div>
          </div>
        )}

        {tab === 'ai' && (
          <div className="space-y-6">
            <Card className="space-y-4 p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AiBadge label="NL Analytics" />
                  <h2 className="font-heading text-lg font-bold text-ink">
                    Ask Lumora AI About Platform Operations
                  </h2>
                </div>
                {aiInsight && <AiFeedbackButtons traceId={aiInsight.traceId} />}
              </div>
              <form
                onSubmit={aiForm.handleSubmit((v) =>
                  askAiInsights.mutateAsync(v),
                )}
                noValidate
                className="space-y-2"
              >
                <FormField
                  id="ai-question"
                  label="Natural-Language Question"
                  error={aiForm.formState.errors.question?.message}
                >
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      id="ai-question"
                      placeholder="e.g. Which show times underperform on weekdays?"
                      {...aiForm.register('question')}
                    />
                    <Button type="submit" disabled={askAiInsights.isPending}>
                      {askAiInsights.isPending ? 'Analyzing...' : 'Run Query'}
                    </Button>
                  </div>
                </FormField>
              </form>
              {aiInsight && (
                <div className="space-y-4 rounded-control border border-subtle bg-elevated p-4">
                  <p className="text-sm text-ink-secondary">{aiInsight.summary}</p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {aiInsight.chartData.map((d) => (
                      <div
                        key={d.label}
                        className="rounded-control border border-subtle bg-surface p-3"
                      >
                        <p className="text-xs text-ink-secondary">{d.label}</p>
                        <p className="mt-1 text-lg font-bold text-brand">
                          {d.value}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="space-y-3 p-6">
                <div className="flex items-center gap-2">
                  <AiBadge label="Forecast" />
                  <h3 className="font-heading text-lg font-bold text-ink">
                    Upcoming Show Demand Forecast
                  </h3>
                </div>
                {(anomaliesData?.forecasts || []).map((f) => (
                  <div
                    key={f.showId}
                    className="flex items-center justify-between rounded-control border border-subtle bg-elevated p-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-ink">{f.movieTitle}</p>
                      <p className="text-xs text-ink-secondary">{f.theatreName}</p>
                    </div>
                    <div className="text-right text-xs">
                      <span className="text-ink-secondary">
                        Now {f.currentOccupancyPct}%
                      </span>{' '}
                      →{' '}
                      <span className="font-bold text-semantic-success">
                        Est. {f.predictedOccupancyPct}%
                      </span>
                    </div>
                  </div>
                ))}
              </Card>

              <Card className="space-y-3 p-6">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-brand" />
                  <h3 className="font-heading text-lg font-bold text-ink">
                    Anomaly & Hold-Abuse Radar
                  </h3>
                </div>
                {!anomaliesData?.anomalies.length ? (
                  <p className="text-sm text-ink-secondary">
                    No suspicious seat-hold or cancellation anomalies detected in the last 24h.
                  </p>
                ) : (
                  anomaliesData.anomalies.map((a) => (
                    <div
                      key={a.userId}
                      className="flex items-center justify-between rounded-control border border-semantic-danger/40 bg-semantic-danger/10 p-3 text-sm"
                    >
                      <div>
                        <p className="font-semibold text-ink">{a.email}</p>
                        <p className="text-xs text-ink-secondary">{a.reason}</p>
                      </div>
                      <Badge variant="rose">{a.severity}</Badge>
                    </div>
                  ))
                )}
              </Card>
            </div>
          </div>
        )}

        {tab === 'movies' && (
          <div className="grid gap-8 lg:grid-cols-3">
            <Card className="space-y-4 p-6 lg:col-span-1">
              <h2 className="font-heading text-lg font-bold text-ink">
                Add Movie Manually
              </h2>
              <form
                onSubmit={movieForm.handleSubmit((v) =>
                  createMovie.mutateAsync(v),
                )}
                noValidate
                className="space-y-3"
              >
                <FormField
                  id="m-title"
                  label="Title"
                  error={movieForm.formState.errors.title?.message}
                >
                  <Input id="m-title" {...movieForm.register('title')} />
                </FormField>
                <FormField
                  id="m-syn"
                  label="Synopsis"
                  error={movieForm.formState.errors.synopsis?.message}
                >
                  <textarea
                    id="m-syn"
                    rows={3}
                    className="w-full rounded-control border border-subtle bg-elevated p-2.5 text-sm text-ink"
                    {...movieForm.register('synopsis')}
                  />
                </FormField>
                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    id="m-dur"
                    label="Duration (mins)"
                    error={movieForm.formState.errors.durationMins?.message}
                  >
                    <Input
                      id="m-dur"
                      type="number"
                      {...movieForm.register('durationMins')}
                    />
                  </FormField>
                  <FormField
                    id="m-lang"
                    label="Language"
                    error={movieForm.formState.errors.language?.message}
                  >
                    <Input id="m-lang" {...movieForm.register('language')} />
                  </FormField>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    id="m-fmt"
                    label="Formats (CSV)"
                    error={movieForm.formState.errors.formatsCsv?.message}
                  >
                    <Input id="m-fmt" {...movieForm.register('formatsCsv')} />
                  </FormField>
                  <FormField
                    id="m-cert"
                    label="Certification"
                    error={movieForm.formState.errors.certification?.message}
                  >
                    <Input id="m-cert" {...movieForm.register('certification')} />
                  </FormField>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    id="m-rel"
                    label="Release Date"
                    error={movieForm.formState.errors.releaseDate?.message}
                  >
                    <Input
                      id="m-rel"
                      type="date"
                      {...movieForm.register('releaseDate')}
                    />
                  </FormField>
                  <FormField
                    id="m-genre"
                    label="Primary Genre"
                    error={movieForm.formState.errors.genreId?.message}
                  >
                    <select
                      id="m-genre"
                      className="h-11 w-full rounded-control border border-subtle bg-elevated px-3 text-sm text-ink"
                      {...movieForm.register('genreId')}
                    >
                      {genres?.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </FormField>
                </div>
                <FormField
                  id="m-poster"
                  label="Poster URL"
                  error={movieForm.formState.errors.posterUrl?.message}
                >
                  <Input
                    id="m-poster"
                    type="url"
                    {...movieForm.register('posterUrl')}
                  />
                </FormField>
                <FormField
                  id="m-trailer"
                  label="Trailer Embed URL (optional)"
                  error={movieForm.formState.errors.trailerUrl?.message}
                >
                  <Input
                    id="m-trailer"
                    type="url"
                    {...movieForm.register('trailerUrl')}
                  />
                </FormField>
                <Button type="submit" className="w-full" disabled={createMovie.isPending}>
                  {createMovie.isPending ? 'Creating...' : 'Create Movie'}
                </Button>
              </form>
            </Card>

            <div className="space-y-6 lg:col-span-2">
              <Card className="space-y-4 p-6">
                <h2 className="font-heading text-lg font-bold text-ink">
                  Import from TMDB
                </h2>
                <div className="flex gap-2">
                  <Input
                    value={tmdbQuery}
                    onChange={(e) => setTmdbQuery(e.target.value)}
                    placeholder="Search TMDB title..."
                  />
                  <Button onClick={searchTmdb} className="gap-1.5">
                    <Search className="h-4 w-4" />
                    Search
                  </Button>
                </div>
                <div className="space-y-2">
                  {tmdbResults.map((m) => (
                    <div
                      key={m.tmdbId}
                      className="flex items-center justify-between rounded-control border border-subtle p-3"
                    >
                      <div>
                        <p className="font-semibold text-ink">{m.title}</p>
                        <p className="text-xs text-ink-secondary">
                          {m.releaseDate}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        onClick={() => importTmdb.mutate(m.tmdbId)}
                      >
                        Import
                      </Button>
                    </div>
                  ))}
                </div>
              </Card>

              <Card className="space-y-3 p-6">
                <h2 className="font-heading text-lg font-bold text-ink">
                  Catalog Status Control
                </h2>
                <div className="max-h-96 space-y-2 overflow-y-auto">
                  {movies?.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between rounded-control border border-subtle p-3 text-sm"
                    >
                      <span className="font-medium text-ink">{m.title}</span>
                      <select
                        value={m.status}
                        onChange={(e) =>
                          updateMovieStatus.mutate({
                            id: m.id,
                            status: e.target.value as MovieStatus,
                          })
                        }
                        className="rounded-lg border border-subtle bg-elevated px-2.5 py-1 text-xs text-ink"
                      >
                        <option value={MovieStatus.NOW_SHOWING}>NOW_SHOWING</option>
                        <option value={MovieStatus.UPCOMING}>UPCOMING</option>
                        <option value={MovieStatus.ARCHIVED}>ARCHIVED</option>
                      </select>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        )}

        {tab === 'theatres' && (
          <div className="grid gap-8 lg:grid-cols-2">
            <Card className="space-y-3 p-6">
              <h2 className="font-heading text-lg font-bold text-ink">
                Theatre Approvals
              </h2>
              {theatres?.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-control border border-subtle p-3.5"
                >
                  <div>
                    <p className="font-semibold text-ink">{t.name}</p>
                    <p className="text-xs text-ink-secondary">
                      {t.city} • Owner: {t.owner.name}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant={t.isApproved ? 'outline' : 'primary'}
                    disabled={approveTheatre.isPending}
                    onClick={() =>
                      approveTheatre.mutate({
                        id: t.id,
                        isApproved: !t.isApproved,
                      })
                    }
                    className="gap-1"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {t.isApproved ? 'Approved' : 'Approve'}
                  </Button>
                </div>
              ))}
            </Card>

            <Card className="space-y-3 p-6">
              <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-ink">
                <Users className="h-5 w-5 text-brand" />
                User Moderation & Roles
              </h2>
              {users?.map((u) => (
                <div
                  key={u.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-subtle p-3.5 text-sm"
                >
                  <div>
                    <p className="font-semibold text-ink">{u.name}</p>
                    <p className="text-xs text-ink-secondary">{u.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Role for ${u.email}`}
                      value={u.role}
                      onChange={(e) =>
                        moderateUser.mutate({
                          id: u.id,
                          role: e.target.value as UserRole,
                        })
                      }
                      className="h-8 rounded-lg border border-subtle bg-elevated px-2 text-xs text-ink"
                    >
                      <option value={UserRole.USER}>USER</option>
                      <option value={UserRole.THEATRE_ADMIN}>THEATRE_ADMIN</option>
                      <option value={UserRole.SUPER_ADMIN}>SUPER_ADMIN</option>
                    </select>
                    <Button
                      size="sm"
                      variant={u.isActive ? 'secondary' : 'danger'}
                      disabled={moderateUser.isPending}
                      onClick={() =>
                        moderateUser.mutate({ id: u.id, isActive: !u.isActive })
                      }
                    >
                      {u.isActive ? 'Active' : 'Suspended'}
                    </Button>
                  </div>
                </div>
              ))}
            </Card>
          </div>
        )}

        {tab === 'coupons' && (
          <div className="grid gap-8 lg:grid-cols-2">
            <Card className="space-y-4 p-6">
              <h2 className="font-heading text-lg font-bold text-ink">
                Create Promo Coupon
              </h2>
              <form
                onSubmit={couponForm.handleSubmit((v) =>
                  createCoupon.mutateAsync(v),
                )}
                noValidate
                className="space-y-3.5"
              >
                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    id="c-code"
                    label="Code"
                    error={couponForm.formState.errors.code?.message}
                  >
                    <Input
                      id="c-code"
                      className="uppercase"
                      placeholder="FEST100"
                      {...couponForm.register('code')}
                    />
                  </FormField>
                  <FormField
                    id="c-type"
                    label="Discount Type"
                    error={couponForm.formState.errors.discountType?.message}
                  >
                    <select
                      id="c-type"
                      className="h-11 w-full rounded-control border border-subtle bg-elevated px-3 text-sm text-ink"
                      {...couponForm.register('discountType')}
                    >
                      <option value={CouponDiscountType.FLAT}>FLAT (₹)</option>
                      <option value={CouponDiscountType.PERCENTAGE}>
                        PERCENTAGE (%)
                      </option>
                    </select>
                  </FormField>
                </div>
                <FormField
                  id="c-desc"
                  label="Description"
                  error={couponForm.formState.errors.description?.message}
                >
                  <Input
                    id="c-desc"
                    placeholder="Flat ₹100 off weekend screenings"
                    {...couponForm.register('description')}
                  />
                </FormField>
                <div className="grid grid-cols-3 gap-3">
                  <FormField
                    id="c-val"
                    label="Value (₹ or %)"
                    error={couponForm.formState.errors.discountValue?.message}
                  >
                    <Input
                      id="c-val"
                      type="number"
                      {...couponForm.register('discountValue')}
                    />
                  </FormField>
                  <FormField
                    id="c-min"
                    label="Min Order ₹"
                    error={couponForm.formState.errors.minOrderRupees?.message}
                  >
                    <Input
                      id="c-min"
                      type="number"
                      {...couponForm.register('minOrderRupees')}
                    />
                  </FormField>
                  <FormField
                    id="c-max"
                    label="Max Cap ₹"
                    error={couponForm.formState.errors.maxDiscountRupees?.message}
                  >
                    <Input
                      id="c-max"
                      type="number"
                      {...couponForm.register('maxDiscountRupees')}
                    />
                  </FormField>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    id="c-limit"
                    label="Usage Limit"
                    error={couponForm.formState.errors.usageLimit?.message}
                  >
                    <Input
                      id="c-limit"
                      type="number"
                      {...couponForm.register('usageLimit')}
                    />
                  </FormField>
                  <FormField
                    id="c-days"
                    label="Valid Days"
                    error={couponForm.formState.errors.validDays?.message}
                  >
                    <Input
                      id="c-days"
                      type="number"
                      {...couponForm.register('validDays')}
                    />
                  </FormField>
                </div>
                <Button
                  type="submit"
                  disabled={
                    couponForm.formState.isSubmitting || createCoupon.isPending
                  }
                >
                  Create Coupon
                </Button>
              </form>
            </Card>

            <Card className="space-y-3 p-6">
              <h2 className="font-heading text-lg font-bold text-ink">
                Active & Scheduled Coupons
              </h2>
              {coupons?.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-control border border-subtle p-3.5 text-sm"
                >
                  <div>
                    <p className="font-mono font-bold text-brand">{c.code}</p>
                    <p className="text-xs text-ink-secondary">{c.description}</p>
                  </div>
                  <Button
                    size="sm"
                    variant={c.isActive ? 'secondary' : 'outline'}
                    onClick={() =>
                      toggleCoupon.mutate({ id: c.id, isActive: !c.isActive })
                    }
                  >
                    {c.isActive ? `Active (${c.usedCount}x)` : 'Disabled'}
                  </Button>
                </div>
              ))}
            </Card>
          </div>
        )}

        {tab === 'refunds' && (
          <Card className="space-y-3 p-6">
            <h2 className="font-heading text-lg font-bold text-ink">
              Refunds & Disputes
            </h2>
            {(refunds || []).map((b) => (
              <div
                key={b.id}
                className="flex flex-col justify-between gap-3 rounded-control border border-subtle p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="font-semibold text-ink">
                    {b.bookingCode} — {b.show.movie.title}
                  </p>
                  <p className="text-xs text-ink-secondary">
                    {b.user.name} ({b.user.email}) • Paid {formatINR(b.totalAmount)}{' '}
                    • {b.status}
                  </p>
                </div>
                {b.status === 'CONFIRMED' ? (
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={processRefund.isPending}
                    onClick={() => processRefund.mutate(b.id)}
                  >
                    Issue Full Refund
                  </Button>
                ) : (
                  <Badge variant="emerald">
                    Refunded {formatINR(b.refundAmount)}
                  </Badge>
                )}
              </div>
            ))}
          </Card>
        )}
      </div>
    </AuthGuard>
  );
}
