export interface PricingPlan {
  id: string;
  name: string;
  duration: string;
  priceInr: number;
  featured?: boolean;
  free?: boolean;
}

export const PRICING_PLANS: PricingPlan[] = [
  { id: 'free-month', name: 'Free month', duration: '1 month', priceInr: 0, free: true },
  { id: 'six-months', name: '6 months', duration: '6 months', priceInr: 180 },
  { id: 'twelve-months', name: '12 months', duration: '12 months', priceInr: 299, featured: true },
  { id: 'lifetime', name: 'Lifetime', duration: 'One-time', priceInr: 999 },
];

export const PRICING_FEATURES = [
  'Daily tasks and goal tracking',
  'Pomodoro focus timer and 24-hour timeline',
  'English and Hindi reminders',
  'Today, weekly, and monthly leaderboard',
];