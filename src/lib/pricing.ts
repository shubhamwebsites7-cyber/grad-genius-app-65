export interface PricingPlan {
  id: string;
  name: string;
  duration: string;
  priceInr: number;
  priceUsd: number;
  featured?: boolean;
  free?: boolean;
}

// Fallback catalog; live prices are loaded from the subscription_plans table when available.
export const PRICING_PLANS: PricingPlan[] = [
  { id: 'free-month', name: 'Free month', duration: '1 month', priceInr: 0, priceUsd: 0, free: true },
  { id: 'six-months', name: '6 months', duration: '6 months', priceInr: 180, priceUsd: 2.99 },
  { id: 'twelve-months', name: '12 months', duration: '12 months', priceInr: 299, priceUsd: 4.99, featured: true },
  { id: 'lifetime', name: 'Lifetime', duration: 'One-time', priceInr: 999, priceUsd: 14.99 },
];

export const PRICING_FEATURES = [
  'Daily tasks and goal tracking',
  'Pomodoro focus timer and 24-hour timeline',
  'English and Hindi reminders',
  'Today, weekly, and monthly leaderboard',
];

/** India (by time zone or locale) sees INR; everyone else sees USD. */
export function detectCurrency(): 'INR' | 'USD' {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta') return 'INR';
    if (typeof navigator !== 'undefined' && /-IN$/i.test(navigator.language)) return 'INR';
  } catch { /* ignore */ }
  return 'USD';
}

export function formatPrice(plan: PricingPlan, currency: 'INR' | 'USD') {
  const amount = currency === 'INR' ? plan.priceInr : plan.priceUsd;
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency', currency, maximumFractionDigits: currency === 'INR' ? 0 : 2,
  }).format(amount);
}

type PlanRow = { id: string; name: string; duration: string; price_inr: number; price_usd: number; featured: boolean; free: boolean };
export const rowToPlan = (r: PlanRow): PricingPlan => ({
  id: r.id, name: r.name, duration: r.duration, priceInr: Number(r.price_inr), priceUsd: Number(r.price_usd), featured: r.featured, free: r.free,
});
