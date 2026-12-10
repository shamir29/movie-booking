import { z } from 'zod';
import {
  CouponDiscountType,
  MovieStatus,
  SeatCategory,
  UserRole,
} from './enums';

export const signupSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().toLowerCase(),
  password: z
    .string()
    .min(8)
    .max(100)
    .regex(/[A-Z]/, 'Password must include an uppercase letter')
    .regex(/[0-9]/, 'Password must include a number'),
  phone: z.string().trim().min(7).max(20).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10),
  password: z
    .string()
    .min(8)
    .max(100)
    .regex(/[A-Z]/, 'Password must include an uppercase letter')
    .regex(/[0-9]/, 'Password must include a number'),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().min(7).max(20).nullable().optional(),
  avatarUrl: z.string().url().nullable().optional(),
});

export const lockSeatsSchema = z.object({
  showId: z.string().cuid(),
  seatIds: z.array(z.string().cuid()).min(1).max(10),
  couponCode: z.string().trim().toUpperCase().optional(),
});

export const confirmMockPaymentSchema = z.object({
  bookingId: z.string().cuid(),
  orderId: z.string().min(3),
  succeed: z.boolean().default(true),
});

export const verifyRazorpayPaymentSchema = z.object({
  bookingId: z.string().cuid(),
  razorpayOrderId: z.string().min(3),
  razorpayPaymentId: z.string().min(3),
  razorpaySignature: z.string().min(10),
});

export const createReviewSchema = z.object({
  movieId: z.string().cuid(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(5).max(1000),
});

export const createCouponSchema = z.object({
  code: z.string().trim().toUpperCase().min(3).max(24),
  description: z.string().trim().min(3).max(200),
  discountType: z.nativeEnum(CouponDiscountType),
  discountValue: z.number().int().positive(),
  maxDiscount: z.number().int().positive().nullable().optional(),
  minOrderAmount: z.number().int().min(0).default(0),
  validFrom: z.string().datetime(),
  validUntil: z.string().datetime(),
  usageLimit: z.number().int().positive().nullable().optional(),
});

export const createMovieSchema = z.object({
  title: z.string().trim().min(1).max(150),
  synopsis: z.string().trim().min(10).max(3000),
  durationMins: z.number().int().min(30).max(400),
  language: z.string().trim().min(2).max(40),
  formats: z.array(z.string().trim().min(2).max(10)).min(1),
  certification: z.string().trim().min(1).max(10),
  releaseDate: z.string().datetime(),
  posterUrl: z.string().url(),
  backdropUrl: z.string().url().optional(),
  trailerUrl: z.string().url().optional(),
  status: z.nativeEnum(MovieStatus).default(MovieStatus.NOW_SHOWING),
  genreIds: z.array(z.string().cuid()).min(1),
  cast: z
    .array(
      z.object({
        name: z.string().trim().min(1),
        role: z.string().trim().min(1),
        avatarUrl: z.string().url().optional(),
      }),
    )
    .default([]),
});

export const createTheatreSchema = z.object({
  name: z.string().trim().min(2).max(120),
  city: z.string().trim().min(2).max(60),
  address: z.string().trim().min(5).max(250),
  state: z.string().trim().min(2).max(60),
  pincode: z.string().trim().min(4).max(12),
});

export const createScreenSchema = z.object({
  theatreId: z.string().cuid(),
  name: z.string().trim().min(1).max(50),
  seats: z
    .array(
      z.object({
        row: z.string().trim().min(1).max(3),
        number: z.number().int().min(1).max(50),
        category: z.nativeEnum(SeatCategory),
        isActive: z.boolean().optional(),
      }),
    )
    .min(1),
});

export const createShowSchema = z.object({
  movieId: z.string().cuid(),
  screenId: z.string().cuid(),
  startTime: z.string().datetime(),
  format: z.string().trim().min(2).max(10),
  language: z.string().trim().min(2).max(40),
  priceRegular: z.number().int().positive(),
  pricePremium: z.number().int().positive(),
  priceRecliner: z.number().int().positive(),
});

export const moderateUserSchema = z.object({
  role: z.nativeEnum(UserRole).optional(),
  isActive: z.boolean().optional(),
});

export const applyCouponSchema = z.object({
  code: z.string().trim().toUpperCase().min(2).max(24),
});

export const cancelBookingSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

export const validateTicketSchema = z.object({
  bookingCode: z.string().trim().min(3).max(64),
});

export const createPaymentOrderSchema = z.object({
  bookingId: z.string().cuid(),
});

export const validateCouponSchema = z.object({
  code: z.string().trim().toUpperCase().min(2).max(24),
  subtotalAmount: z.number().int().min(0),
});

export const toggleActiveSchema = z.object({
  isActive: z.boolean(),
});

export const updateShowSchema = z.object({
  priceRegular: z.number().int().positive().optional(),
  pricePremium: z.number().int().positive().optional(),
  priceRecliner: z.number().int().positive().optional(),
  isActive: z.boolean().optional(),
});

export const updateMovieStatusSchema = z.object({
  status: z.nativeEnum(MovieStatus),
});

export const importTmdbSchema = z.object({
  tmdbId: z.number().int().positive(),
});

export const approveTheatreSchema = z.object({
  isApproved: z.boolean(),
});

export const refundBookingSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

export const aiAssistantRequestSchema = z.object({
  message: z.string().trim().min(2).max(500),
  city: z.string().trim().min(2).max(60).optional(),
});

export const aiAdminQuerySchema = z.object({
  question: z.string().trim().min(3).max(400),
});

export const aiFeedbackSchema = z.object({
  traceId: z.string().min(3).max(80),
  rating: z.union([z.literal(1), z.literal(-1)]),
});

export const idParamSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid identifier format');

const emptyToUndefined = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((val) => (val === '' || val === null ? undefined : val), schema);

export const movieListQuerySchema = z.object({
  status: emptyToUndefined(z.nativeEnum(MovieStatus).optional()),
  genre: emptyToUndefined(z.string().trim().max(60).optional()),
  language: emptyToUndefined(z.string().trim().max(40).optional()),
  format: emptyToUndefined(z.string().trim().max(20).optional()),
  minRating: emptyToUndefined(z.coerce.number().min(0).max(5).optional()),
  search: emptyToUndefined(z.string().trim().max(120).optional()),
});

export const showListQuerySchema = z.object({
  movieId: idParamSchema,
  city: emptyToUndefined(z.string().trim().max(60).optional()),
  date: emptyToUndefined(
    z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date').optional(),
  ),
});

export const cityShowsQuerySchema = z.object({
  city: emptyToUndefined(z.string().trim().max(60).optional()),
  date: emptyToUndefined(
    z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date').optional(),
  ),
});

export const cityFilterQuerySchema = z.object({
  city: emptyToUndefined(z.string().trim().max(60).optional()),
});

export const wishlistToggleSchema = z.object({
  notifyOnRelease: z.boolean().optional(),
});

export const verifyEmailQuerySchema = z.object({
  token: z.string().trim().min(10).max(256),
});

export const bestSeatsQuerySchema = z.object({
  count: emptyToUndefined(z.coerce.number().int().min(1).max(10).default(2)),
});

export const searchQuerySchema = z.object({
  q: z.string().trim().max(200).default(''),
});

export const demoLoginSchema = z.object({
  role: z.nativeEnum(UserRole),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type LockSeatsInput = z.infer<typeof lockSeatsSchema>;
export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type CreateCouponInput = z.infer<typeof createCouponSchema>;
export type CreateMovieInput = z.infer<typeof createMovieSchema>;
export type CreateTheatreInput = z.infer<typeof createTheatreSchema>;
export type CreateScreenInput = z.infer<typeof createScreenSchema>;
export type CreateShowInput = z.infer<typeof createShowSchema>;


