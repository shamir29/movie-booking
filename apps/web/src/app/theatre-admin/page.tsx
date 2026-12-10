'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Edit3,
  QrCode,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  createTheatreSchema,
  SeatCategory,
  UserRole,
  validateTicketSchema,
} from '@lumora/shared';
import { api, ApiError } from '@/lib/api';
import { formatINR, formatShowDate, formatShowTime } from '@/lib/utils';
import { AuthGuard } from '@/components/auth-guard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge, Card } from '@/components/ui/primitives';
import { FormField } from '@/components/ui/form-field';
import { AiBadge } from '@/components/ai/ai-badge';

const showFormSchema = z.object({
  movieId: z.string().min(1, 'Select a movie'),
  screenId: z.string().min(1, 'Select a screen'),
  startTime: z.string().min(1, 'Select a show date & time'),
  format: z.string().min(2),
  language: z.string().min(2, 'Enter show language'),
  priceRegularRupees: z.coerce.number().int().min(50).max(5000),
  pricePremiumRupees: z.coerce.number().int().min(50).max(8000),
  priceReclinerRupees: z.coerce.number().int().min(50).max(15000),
});

const screenFormSchema = z.object({
  theatreId: z.string().min(1, 'Select a theatre'),
  name: z.string().trim().min(1, 'Screen name is required').max(50),
  rowCount: z.coerce.number().int().min(2).max(12),
  colCount: z.coerce.number().int().min(4).max(16),
});

const editPricingSchema = z.object({
  priceRegularRupees: z.coerce.number().int().min(50).max(5000),
  pricePremiumRupees: z.coerce.number().int().min(50).max(8000),
  priceReclinerRupees: z.coerce.number().int().min(50).max(15000),
});

interface TheatreMine {
  id: string;
  name: string;
  city: string;
  address: string;
  isApproved: boolean;
  screens: { id: string; name: string; totalSeats: number }[];
}

interface AdminShowRow {
  id: string;
  startTime: string;
  format: string;
  language: string;
  priceRegular: number;
  pricePremium: number;
  priceRecliner: number;
  bookedSeats: number;
  totalSeats: number;
  occupancyPct: number;
  revenuePaise: number;
  movie: { title: string };
  screen: { name: string; theatre: { name: string; city: string } };
}

export default function TheatreAdminPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'theatres' | 'shows' | 'scanner'>('shows');
  const [rowCategories, setRowCategories] = useState<Record<string, SeatCategory>>({
    A: SeatCategory.RECLINER,
    B: SeatCategory.RECLINER,
    C: SeatCategory.PREMIUM,
    D: SeatCategory.PREMIUM,
  });
  const [disabledSeats, setDisabledSeats] = useState<Set<string>>(new Set());
  const [editingShow, setEditingShow] = useState<AdminShowRow | null>(null);
  const [pricingSuggestion, setPricingSuggestion] = useState<{
    showId: string;
    multiplier: number;
    rationale: string;
    suggested: { priceRegular: number; pricePremium: number; priceRecliner: number };
  } | null>(null);
  const [scanResult, setScanResult] = useState<{
    alreadyCheckedIn: boolean;
    checkedInAt: string;
    booking: {
      bookingCode: string;
      user: { name: string; email: string };
      show: { movie: { title: string }; screen: { name: string } };
    };
  } | null>(null);

  const { data: theatres } = useQuery({
    queryKey: ['mine-theatres'],
    queryFn: () => api.get<TheatreMine[]>('/theatres/mine'),
  });

  const { data: shows } = useQuery({
    queryKey: ['admin-shows'],
    queryFn: () => api.get<AdminShowRow[]>('/shows/admin/list'),
  });

  const { data: movies } = useQuery({
    queryKey: ['all-movies-select'],
    queryFn: () =>
      api.get<{ id: string; title: string; language: string }[]>('/movies'),
  });

  // Theatre RHF
  const theatreForm = useForm<z.infer<typeof createTheatreSchema>>({
    resolver: zodResolver(createTheatreSchema),
    defaultValues: {
      name: '',
      city: 'Mumbai',
      address: '',
      state: 'Maharashtra',
      pincode: '400001',
    },
  });

  // Screen RHF
  const screenForm = useForm<z.infer<typeof screenFormSchema>>({
    resolver: zodResolver(screenFormSchema),
    defaultValues: {
      theatreId: '',
      name: 'Audi 3 (Atmos)',
      rowCount: 6,
      colCount: 10,
    },
  });
  const watchedRows = Number(screenForm.watch('rowCount') || 6);
  const watchedCols = Number(screenForm.watch('colCount') || 10);

  // Show RHF
  const showForm = useForm<z.infer<typeof showFormSchema>>({
    resolver: zodResolver(showFormSchema),
    defaultValues: {
      movieId: '',
      screenId: '',
      startTime: '',
      format: '2D',
      language: 'English',
      priceRegularRupees: 250,
      pricePremiumRupees: 380,
      priceReclinerRupees: 600,
    },
  });

  // Edit Show Pricing RHF
  const editPricingForm = useForm<z.infer<typeof editPricingSchema>>({
    resolver: zodResolver(editPricingSchema),
    defaultValues: {
      priceRegularRupees: 250,
      pricePremiumRupees: 380,
      priceReclinerRupees: 600,
    },
  });

  // Scanner RHF
  const scanForm = useForm<{ bookingCode: string }>({
    resolver: zodResolver(validateTicketSchema),
    defaultValues: { bookingCode: '' },
  });

  useEffect(() => {
    if (theatres?.[0]?.id && !screenForm.getValues('theatreId')) {
      screenForm.setValue('theatreId', theatres[0].id);
    }
    if (theatres?.[0]?.screens?.[0]?.id && !showForm.getValues('screenId')) {
      showForm.setValue('screenId', theatres[0].screens[0].id);
    }
  }, [theatres, screenForm, showForm]);

  useEffect(() => {
    if (movies?.[0]?.id && !showForm.getValues('movieId')) {
      showForm.setValue('movieId', movies[0].id);
      showForm.setValue('language', movies[0].language);
    }
  }, [movies, showForm]);

  useEffect(() => {
    if (editingShow) {
      editPricingForm.reset({
        priceRegularRupees: Math.round(editingShow.priceRegular / 100),
        pricePremiumRupees: Math.round(editingShow.pricePremium / 100),
        priceReclinerRupees: Math.round(editingShow.priceRecliner / 100),
      });
    }
  }, [editingShow, editPricingForm]);

  const createTheatre = useMutation({
    mutationFn: (values: z.infer<typeof createTheatreSchema>) =>
      api.post('/theatres', values),
    onSuccess: () => {
      toast.success('Theatre submitted for approval!');
      theatreForm.reset();
      queryClient.invalidateQueries({ queryKey: ['mine-theatres'] });
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Failed'),
  });

  const createScreen = useMutation({
    mutationFn: (values: z.infer<typeof screenFormSchema>) => {
      const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
        .split('')
        .slice(0, values.rowCount);
      const seats = letters.flatMap((row) =>
        Array.from({ length: values.colCount }).map((_, idx) => {
          const label = `${row}${idx + 1}`;
          return {
            row,
            number: idx + 1,
            category: rowCategories[row] || SeatCategory.REGULAR,
            isActive: !disabledSeats.has(label),
          };
        }),
      );
      return api.post('/screens', {
        theatreId: values.theatreId,
        name: values.name,
        seats,
      });
    },
    onSuccess: () => {
      toast.success('Screen & seat layout saved!');
      setDisabledSeats(new Set());
      queryClient.invalidateQueries({ queryKey: ['mine-theatres'] });
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Failed'),
  });

  const createShow = useMutation({
    mutationFn: (values: z.infer<typeof showFormSchema>) =>
      api.post('/shows', {
        movieId: values.movieId,
        screenId: values.screenId,
        startTime: new Date(values.startTime).toISOString(),
        format: values.format,
        language: values.language,
        priceRegular: values.priceRegularRupees * 100,
        pricePremium: values.pricePremiumRupees * 100,
        priceRecliner: values.priceReclinerRupees * 100,
      }),
    onSuccess: () => {
      toast.success('Screening scheduled!');
      queryClient.invalidateQueries({ queryKey: ['admin-shows'] });
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Failed'),
  });

  const updateShowPricing = useMutation({
    mutationFn: (values: z.infer<typeof editPricingSchema>) =>
      api.patch(`/shows/${editingShow!.id}`, {
        priceRegular: values.priceRegularRupees * 100,
        pricePremium: values.pricePremiumRupees * 100,
        priceRecliner: values.priceReclinerRupees * 100,
      }),
    onSuccess: () => {
      toast.success('Show pricing updated!');
      setEditingShow(null);
      queryClient.invalidateQueries({ queryKey: ['admin-shows'] });
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Failed'),
  });

  const fetchPricingSuggestion = async (showIdTarget: string) => {
    try {
      const res = await api.get<NonNullable<typeof pricingSuggestion>>(
        `/ai/shows/${showIdTarget}/pricing-suggestion`,
      );
      setPricingSuggestion(res);
    } catch {
      toast.error('Could not fetch AI pricing suggestion');
    }
  };

  const applyPricing = useMutation({
    mutationFn: (showIdTarget: string) =>
      api.post(`/ai/shows/${showIdTarget}/apply-pricing`, {}),
    onSuccess: () => {
      toast.success('Dynamic pricing approved & applied!');
      setPricingSuggestion(null);
      queryClient.invalidateQueries({ queryKey: ['admin-shows'] });
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Failed'),
  });

  const validateTicket = useMutation({
    mutationFn: (values: { bookingCode: string }) => {
      let code = values.bookingCode.trim();
      if (code.startsWith('{')) {
        try {
          const parsed = JSON.parse(code) as { bookingCode?: string };
          if (parsed.bookingCode) code = parsed.bookingCode;
        } catch {
          // ignore
        }
      }
      return api.post<NonNullable<typeof scanResult>>('/bookings/scan/validate', {
        bookingCode: code,
      });
    },
    onSuccess: (res) => {
      setScanResult(res);
      toast.success(
        res.alreadyCheckedIn
          ? 'Ticket already checked in'
          : 'Valid pass — Checked in!',
      );
    },
    onError: (err) => {
      setScanResult(null);
      toast.error(err instanceof ApiError ? err.message : 'Invalid pass');
    },
  });

  const allScreens = (theatres || []).flatMap((t) =>
    t.screens.map((s) => ({ ...s, theatreName: t.name })),
  );

  return (
    <AuthGuard allowedRoles={[UserRole.THEATRE_ADMIN, UserRole.SUPER_ADMIN]}>
      <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-display text-3xl font-bold text-ink">
              Theatre Partner Studio
            </h1>
            <p className="text-sm text-ink-secondary">
              Configure halls, seat layouts, showtimes, AI pricing, and QR check-in
            </p>
          </div>
          <div className="inline-flex flex-wrap rounded-control border border-subtle bg-surface p-1">
            {[
              { id: 'shows', label: 'Shows & Pricing', icon: Calendar },
              { id: 'theatres', label: 'Halls & Seat Builder', icon: Building2 },
              { id: 'scanner', label: 'QR Pass Scanner', icon: QrCode },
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

        {tab === 'shows' && (
          <div className="grid gap-8 lg:grid-cols-3">
            <Card className="p-6 lg:col-span-1">
              <h2 className="mb-4 font-heading text-lg font-bold text-ink">
                Schedule Screening
              </h2>
              <form
                onSubmit={showForm.handleSubmit((v) => createShow.mutateAsync(v))}
                noValidate
                className="space-y-3.5"
              >
                <FormField
                  id="show-movie"
                  label="Movie"
                  error={showForm.formState.errors.movieId?.message}
                >
                  <select
                    id="show-movie"
                    className="h-11 w-full rounded-control border border-subtle bg-elevated px-3 text-sm text-ink"
                    {...showForm.register('movieId', {
                      onChange: (e) => {
                        const found = movies?.find((m) => m.id === e.target.value);
                        if (found) showForm.setValue('language', found.language);
                      },
                    })}
                  >
                    {movies?.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField
                  id="show-screen"
                  label="Screen"
                  error={showForm.formState.errors.screenId?.message}
                >
                  <select
                    id="show-screen"
                    className="h-11 w-full rounded-control border border-subtle bg-elevated px-3 text-sm text-ink"
                    {...showForm.register('screenId')}
                  >
                    {allScreens.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.theatreName} — {s.name}
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField
                  id="show-start"
                  label="Start Time"
                  error={showForm.formState.errors.startTime?.message}
                >
                  <Input
                    id="show-start"
                    type="datetime-local"
                    aria-invalid={Boolean(showForm.formState.errors.startTime)}
                    {...showForm.register('startTime')}
                  />
                </FormField>

                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    id="show-format"
                    label="Format"
                    error={showForm.formState.errors.format?.message}
                  >
                    <select
                      id="show-format"
                      className="h-11 w-full rounded-control border border-subtle bg-elevated px-3 text-sm text-ink"
                      {...showForm.register('format')}
                    >
                      <option value="2D">2D</option>
                      <option value="3D">3D</option>
                      <option value="IMAX">IMAX</option>
                      <option value="4DX">4DX</option>
                    </select>
                  </FormField>
                  <FormField
                    id="show-lang"
                    label="Language"
                    error={showForm.formState.errors.language?.message}
                  >
                    <Input id="show-lang" {...showForm.register('language')} />
                  </FormField>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <FormField
                    id="show-reg"
                    label="Regular ₹"
                    error={showForm.formState.errors.priceRegularRupees?.message}
                  >
                    <Input
                      id="show-reg"
                      type="number"
                      inputMode="numeric"
                      {...showForm.register('priceRegularRupees')}
                    />
                  </FormField>
                  <FormField
                    id="show-prem"
                    label="Premium ₹"
                    error={showForm.formState.errors.pricePremiumRupees?.message}
                  >
                    <Input
                      id="show-prem"
                      type="number"
                      inputMode="numeric"
                      {...showForm.register('pricePremiumRupees')}
                    />
                  </FormField>
                  <FormField
                    id="show-rec"
                    label="Recliner ₹"
                    error={showForm.formState.errors.priceReclinerRupees?.message}
                  >
                    <Input
                      id="show-rec"
                      type="number"
                      inputMode="numeric"
                      {...showForm.register('priceReclinerRupees')}
                    />
                  </FormField>
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  disabled={showForm.formState.isSubmitting || createShow.isPending}
                >
                  {createShow.isPending ? 'Scheduling...' : 'Create Show'}
                </Button>
              </form>
            </Card>

            <Card className="overflow-hidden p-6 lg:col-span-2">
              <h2 className="mb-4 font-heading text-lg font-bold text-ink">
                Show Occupancy, Pricing & Revenue
              </h2>

              {editingShow && (
                <form
                  onSubmit={editPricingForm.handleSubmit((v) =>
                    updateShowPricing.mutateAsync(v),
                  )}
                  className="mb-4 space-y-3 rounded-control border border-violet/45 bg-elevated p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-ink">
                      Edit Pricing: {editingShow.movie.title} (
                      {formatShowTime(editingShow.startTime)})
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingShow(null)}
                      className="text-xs text-ink-secondary hover:text-ink"
                    >
                      Close
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <FormField
                      id="edit-reg"
                      label="Regular ₹"
                      error={
                        editPricingForm.formState.errors.priceRegularRupees?.message
                      }
                    >
                      <Input
                        id="edit-reg"
                        type="number"
                        {...editPricingForm.register('priceRegularRupees')}
                      />
                    </FormField>
                    <FormField
                      id="edit-prem"
                      label="Premium ₹"
                      error={
                        editPricingForm.formState.errors.pricePremiumRupees?.message
                      }
                    >
                      <Input
                        id="edit-prem"
                        type="number"
                        {...editPricingForm.register('pricePremiumRupees')}
                      />
                    </FormField>
                    <FormField
                      id="edit-rec"
                      label="Recliner ₹"
                      error={
                        editPricingForm.formState.errors.priceReclinerRupees?.message
                      }
                    >
                      <Input
                        id="edit-rec"
                        type="number"
                        {...editPricingForm.register('priceReclinerRupees')}
                      />
                    </FormField>
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={updateShowPricing.isPending}
                  >
                    Save Pricing
                  </Button>
                </form>
              )}

              {pricingSuggestion && (
                <div className="mb-4 flex flex-col justify-between gap-3 rounded-control border border-brand/40 bg-elevated p-4 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex items-center gap-2">
                      <AiBadge label={`AI Pricing ${pricingSuggestion.multiplier}x`} />
                      <span className="text-xs font-semibold text-brand">
                        Reg {formatINR(pricingSuggestion.suggested.priceRegular)} /
                        Prem {formatINR(pricingSuggestion.suggested.pricePremium)} /
                        Rec {formatINR(pricingSuggestion.suggested.priceRecliner)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-ink-secondary">
                      {pricingSuggestion.rationale}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      disabled={applyPricing.isPending}
                      onClick={() => applyPricing.mutate(pricingSuggestion.showId)}
                    >
                      Approve & Apply
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setPricingSuggestion(null)}
                    >
                      Dismiss
                    </Button>
                  </div>
                </div>
              )}

              <div className="space-y-3">
                {(shows || []).slice(0, 15).map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-col justify-between gap-3 rounded-control border border-subtle bg-elevated/70 p-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="font-semibold text-ink">
                        {s.movie.title}{' '}
                        <Badge variant="rose" className="ml-1">
                          {s.format}
                        </Badge>
                      </p>
                      <p className="text-xs text-ink-secondary">
                        {s.screen.theatre.name} • {s.screen.name} •{' '}
                        {formatShowDate(s.startTime)} {formatShowTime(s.startTime)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingShow(s)}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => fetchPricingSuggestion(s.id)}
                      >
                        AI Price
                      </Button>
                      <div className="text-right">
                        <p className="flex items-center gap-1 text-xs text-ink-secondary">
                          <Users className="h-3.5 w-3.5" />
                          {s.bookedSeats}/{s.totalSeats} ({s.occupancyPct}%)
                        </p>
                        <div className="mt-1 h-1.5 w-20 overflow-hidden rounded-full bg-canvas">
                          <div
                            className="h-full bg-semantic-success"
                            style={{ width: `${s.occupancyPct}%` }}
                          />
                        </div>
                      </div>
                      <div className="min-w-[76px] text-right font-bold text-semantic-success">
                        {formatINR(s.revenuePaise)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}

        {tab === 'theatres' && (
          <div className="grid gap-8 lg:grid-cols-2">
            <Card className="space-y-5 p-6">
              <h2 className="font-heading text-lg font-bold text-ink">
                Register New Theatre
              </h2>
              <form
                onSubmit={theatreForm.handleSubmit((v) =>
                  createTheatre.mutateAsync(v),
                )}
                noValidate
                className="space-y-3.5"
              >
                <FormField
                  id="t-name"
                  label="Theatre Name"
                  error={theatreForm.formState.errors.name?.message}
                >
                  <Input
                    id="t-name"
                    placeholder="Lumora Velvet: Bandra"
                    {...theatreForm.register('name')}
                  />
                </FormField>
                <div className="grid grid-cols-3 gap-3">
                  <FormField
                    id="t-city"
                    label="City"
                    error={theatreForm.formState.errors.city?.message}
                  >
                    <Input id="t-city" {...theatreForm.register('city')} />
                  </FormField>
                  <FormField
                    id="t-state"
                    label="State"
                    error={theatreForm.formState.errors.state?.message}
                  >
                    <Input id="t-state" {...theatreForm.register('state')} />
                  </FormField>
                  <FormField
                    id="t-pin"
                    label="Pincode"
                    error={theatreForm.formState.errors.pincode?.message}
                  >
                    <Input
                      id="t-pin"
                      inputMode="numeric"
                      {...theatreForm.register('pincode')}
                    />
                  </FormField>
                </div>
                <FormField
                  id="t-addr"
                  label="Street Address"
                  error={theatreForm.formState.errors.address?.message}
                >
                  <Input
                    id="t-addr"
                    placeholder="14th Road, Bandra West"
                    {...theatreForm.register('address')}
                  />
                </FormField>
                <Button
                  type="submit"
                  disabled={
                    theatreForm.formState.isSubmitting || createTheatre.isPending
                  }
                >
                  Submit Theatre
                </Button>
              </form>

              <div className="border-t border-subtle pt-4">
                <h3 className="text-sm font-semibold text-ink">Your Theatres</h3>
                <div className="mt-2 space-y-2">
                  {theatres?.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between rounded-control border border-subtle p-3 text-sm"
                    >
                      <div>
                        <p className="font-semibold text-ink">{t.name}</p>
                        <p className="text-xs text-ink-secondary">
                          {t.city} • {t.screens.length} screens
                        </p>
                      </div>
                      <Badge variant={t.isApproved ? 'emerald' : 'amber'}>
                        {t.isApproved ? 'Approved' : 'Pending'}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            <Card className="space-y-4 p-6">
              <h2 className="font-heading text-lg font-bold text-ink">
                Interactive Screen & Seat Layout Builder
              </h2>
              <form
                onSubmit={screenForm.handleSubmit((v) =>
                  createScreen.mutateAsync(v),
                )}
                noValidate
                className="space-y-4"
              >
                <FormField
                  id="sc-theatre"
                  label="Theatre"
                  error={screenForm.formState.errors.theatreId?.message}
                >
                  <select
                    id="sc-theatre"
                    className="h-11 w-full rounded-control border border-subtle bg-elevated px-3 text-sm text-ink"
                    {...screenForm.register('theatreId')}
                  >
                    {theatres?.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.city})
                      </option>
                    ))}
                  </select>
                </FormField>

                <div className="grid grid-cols-3 gap-3">
                  <FormField
                    id="sc-name"
                    label="Screen Name"
                    error={screenForm.formState.errors.name?.message}
                  >
                    <Input id="sc-name" {...screenForm.register('name')} />
                  </FormField>
                  <FormField
                    id="sc-rows"
                    label="Rows"
                    error={screenForm.formState.errors.rowCount?.message}
                  >
                    <Input
                      id="sc-rows"
                      type="number"
                      {...screenForm.register('rowCount')}
                    />
                  </FormField>
                  <FormField
                    id="sc-cols"
                    label="Seats/Row"
                    error={screenForm.formState.errors.colCount?.message}
                  >
                    <Input
                      id="sc-cols"
                      type="number"
                      {...screenForm.register('colCount')}
                    />
                  </FormField>
                </div>

                <div className="space-y-2 rounded-control border border-subtle bg-canvas/80 p-4">
                  <p className="text-xs text-ink-secondary">
                    Click row badge to cycle category • Click any seat to toggle gap/inactive:
                  </p>
                  <div className="space-y-2 overflow-x-auto">
                    {'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
                      .split('')
                      .slice(0, Math.min(12, Math.max(2, watchedRows)))
                      .map((row) => {
                        const cat = rowCategories[row] || SeatCategory.REGULAR;
                        const nextCat =
                          cat === SeatCategory.REGULAR
                            ? SeatCategory.PREMIUM
                            : cat === SeatCategory.PREMIUM
                              ? SeatCategory.RECLINER
                              : SeatCategory.REGULAR;
                        return (
                          <div
                            key={row}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setRowCategories((p) => ({
                                  ...p,
                                  [row]: nextCat,
                                }))
                              }
                              className="w-24 shrink-0 rounded border border-subtle bg-elevated px-2 py-1 font-semibold text-brand"
                            >
                              {row}: {cat}
                            </button>
                            <div className="flex gap-1">
                              {Array.from({
                                length: Math.min(16, Math.max(4, watchedCols)),
                              }).map((_, i) => {
                                const lbl = `${row}${i + 1}`;
                                const off = disabledSeats.has(lbl);
                                return (
                                  <button
                                    key={lbl}
                                    type="button"
                                    onClick={() =>
                                      setDisabledSeats((prev) => {
                                        const next = new Set(prev);
                                        if (next.has(lbl)) next.delete(lbl);
                                        else next.add(lbl);
                                        return next;
                                      })
                                    }
                                    className={`h-6 w-6 rounded text-[10px] font-bold ${
                                      off
                                        ? 'bg-canvas text-ink-secondary/30 line-through'
                                        : 'bg-elevated text-ink border border-subtle'
                                    }`}
                                  >
                                    {i + 1}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={
                    screenForm.formState.isSubmitting || createScreen.isPending
                  }
                >
                  Save Screen ({watchedRows * watchedCols - disabledSeats.size}{' '}
                  Active Seats)
                </Button>
              </form>
            </Card>
          </div>
        )}

        {tab === 'scanner' && (
          <Card className="mx-auto max-w-xl space-y-4 p-7">
            <h2 className="font-heading text-xl font-bold text-ink">
              QR Pass Scanner & Check-In
            </h2>
            <p className="text-sm text-ink-secondary">
              Scan QR payload JSON or enter booking code (e.g. LUM-A1B2C3)
            </p>
            <form
              onSubmit={scanForm.handleSubmit((v) =>
                validateTicket.mutateAsync(v),
              )}
              noValidate
              className="space-y-3"
            >
              <FormField
                id="scan-code"
                label="Booking Code"
                error={scanForm.formState.errors.bookingCode?.message}
              >
                <div className="flex gap-2">
                  <Input
                    id="scan-code"
                    placeholder="LUM-XXXXXX or QR JSON"
                    {...scanForm.register('bookingCode')}
                  />
                  <Button type="submit" disabled={validateTicket.isPending}>
                    Validate
                  </Button>
                </div>
              </FormField>
            </form>
            {scanResult && (
              <div className="rounded-control border border-semantic-success/40 bg-semantic-success/10 p-4 text-sm">
                <div className="flex items-center gap-2 font-bold text-semantic-success">
                  <CheckCircle2 className="h-5 w-5" />
                  {scanResult.alreadyCheckedIn
                    ? 'Already Checked In'
                    : 'Check-In Approved'}
                </div>
                <p className="mt-2 font-semibold text-ink">
                  {scanResult.booking.show.movie.title} •{' '}
                  {scanResult.booking.show.screen.name}
                </p>
                <p className="text-xs text-ink-secondary">
                  Guest: {scanResult.booking.user.name} (
                  {scanResult.booking.user.email})
                </p>
              </div>
            )}
          </Card>
        )}
      </div>
    </AuthGuard>
  );
}
