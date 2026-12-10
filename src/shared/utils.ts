import { CONVENIENCE_FEE_PERCENT, SeatCategory } from './enums';

export function formatINR(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function calculateConvenienceFee(subtotalPaise: number): number {
  return Math.round((subtotalPaise * CONVENIENCE_FEE_PERCENT) / 100);
}

export function getShowSeatPrice(
  category: SeatCategory,
  prices: { priceRegular: number; pricePremium: number; priceRecliner: number },
): number {
  switch (category) {
    case SeatCategory.RECLINER:
      return prices.priceRecliner;
    case SeatCategory.PREMIUM:
      return prices.pricePremium;
    case SeatCategory.REGULAR:
    default:
      return prices.priceRegular;
  }
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
