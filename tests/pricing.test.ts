import { describe, expect, test } from 'bun:test';
import { PRICING_PLANS } from '../src/lib/pricing';

describe('DirectionLess pricing', () => {
  test('the one-month plan is free', () => {
    expect(PRICING_PLANS.find((plan) => plan.id === 'free-month')).toMatchObject({ duration: '1 month', priceInr: 0 });
  });

  test('the six-month plan costs ₹180', () => {
    expect(PRICING_PLANS.find((plan) => plan.id === 'six-months')).toMatchObject({ duration: '6 months', priceInr: 180 });
  });

  test('the twelve-month plan costs ₹299 and is featured', () => {
    expect(PRICING_PLANS.find((plan) => plan.id === 'twelve-months')).toMatchObject({ duration: '12 months', priceInr: 299, featured: true });
  });

  test('the lifetime plan costs ₹999 once', () => {
    expect(PRICING_PLANS.find((plan) => plan.id === 'lifetime')).toMatchObject({ duration: 'One-time', priceInr: 999 });
  });
});