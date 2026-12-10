export enum UserRole {
  USER = 'USER',
  THEATRE_ADMIN = 'THEATRE_ADMIN',
  SUPER_ADMIN = 'SUPER_ADMIN',
}

export enum MovieStatus {
  NOW_SHOWING = 'NOW_SHOWING',
  UPCOMING = 'UPCOMING',
  ARCHIVED = 'ARCHIVED',
}

export enum SeatCategory {
  REGULAR = 'REGULAR',
  PREMIUM = 'PREMIUM',
  RECLINER = 'RECLINER',
}

export enum BookingStatus {
  PENDING = 'PENDING',
  CONFIRMED = 'CONFIRMED',
  CANCELLED = 'CANCELLED',
  EXPIRED = 'EXPIRED',
}

export enum PaymentProviderType {
  MOCK = 'MOCK',
  RAZORPAY = 'RAZORPAY',
}

export enum PaymentStatus {
  CREATED = 'CREATED',
  CAPTURED = 'CAPTURED',
  FAILED = 'FAILED',
  REFUNDED = 'REFUNDED',
}

export enum CouponDiscountType {
  PERCENTAGE = 'PERCENTAGE',
  FLAT = 'FLAT',
}

export enum NotificationType {
  BOOKING = 'BOOKING',
  RELEASE = 'RELEASE',
  REFUND = 'REFUND',
  SYSTEM = 'SYSTEM',
}

export const SEAT_LOCK_TTL_SECONDS = 300;
export const CONVENIENCE_FEE_PERCENT = 10;
export const CANCELLATION_CUTOFF_HOURS = 2;

export type SeatAvailabilityStatus = 'AVAILABLE' | 'LOCKED' | 'BOOKED' | 'UNAVAILABLE';

export interface SeatMapItem {
  id: string;
  row: string;
  number: number;
  label: string;
  category: SeatCategory;
  price: number;
  status: SeatAvailabilityStatus;
  lockedByUserId?: string;
}

export interface CastMember {
  name: string;
  role: string;
  avatarUrl?: string;
}

export interface SeatSnapshotItem {
  seatId: string;
  label: string;
  row: string;
  number: number;
  category: SeatCategory;
  price: number;
}
