import { Link } from 'react-router-dom';
import { useState } from 'react';
import { ArrowRight, Check, Clock3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PRICING_FEATURES, detectCurrency, formatPrice } from '@/lib/pricing';
import { usePricingPlans } from '@/hooks/usePricingPlans';

export default function Pricing() {
  const { plans } = usePricingPlans();
  const [currency, setCurrency] = useState<'INR' | 'USD'>(() => detectCurrency());

  return (
    <main className="min-h-screen bg-background px-4 pb-16 pt-10 sm:px-6 sm:pt-16">
      <div className="mx-auto max-w-6xl">
        <section className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-3xl">
            <p className="mb-3 flex items-center gap-2 text-sm font-medium text-primary"><Clock3 className="h-4 w-4" /> Simple plans</p>
            <h1 className="text-3xl font-bold sm:text-4xl">Choose your DirectionLess plan</h1>
            <p className="mt-3 max-w-2xl text-muted-foreground">Start with one free month, then choose the duration that works for you.</p>
          </div>
          <div className="flex rounded-lg bg-muted p-1 text-sm">
            {(['INR', 'USD'] as const).map((c) => (
              <button key={c} onClick={() => setCurrency(c)} className={`rounded-md px-3 py-1 ${currency === c ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground'}`}>
                {c === 'INR' ? '₹ INR' : '$ USD'}
              </button>
            ))}
          </div>
        </section>

        <section aria-label="Plans" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {plans.map((plan) => (
            <Card key={plan.id} className={`flex flex-col ${plan.featured ? 'border-primary ring-1 ring-primary/30' : ''}`}>
              <CardHeader className="min-h-28 border-b">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <CardTitle className="text-lg">{plan.name}</CardTitle>
                  {plan.featured && <span className="text-xs font-semibold text-primary">Most popular</span>}
                  {plan.free && <span className="text-xs font-medium text-muted-foreground">Free</span>}
                </div>
                <p className="text-sm text-muted-foreground">{plan.duration}</p>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col pt-5">
                <p className="mb-5 flex items-baseline gap-1">
                  <span className="text-3xl font-bold tabular-nums">{formatPrice(plan, currency)}</span>
                  <span className="text-sm text-muted-foreground">{plan.free ? 'for your first month' : plan.duration === 'One-time' ? 'one time' : `for ${plan.duration.toLowerCase()}`}</span>
                </p>
                <ul className="mb-6 flex-1 space-y-3">
                  {PRICING_FEATURES.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-sm">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                {plan.free ? (
                  <Link to="/auth" className="mt-auto"><Button className="w-full">Start free <ArrowRight className="ml-2 h-4 w-4" /></Button></Link>
                ) : (
                  <Button className="mt-auto w-full" variant="outline" disabled>Payments coming soon</Button>
                )}
              </CardContent>
            </Card>
          ))}
        </section>

        <p className="mt-6 pt-5 text-sm text-muted-foreground">Paid checkout is not available yet. No payment will be taken from this page.</p>
      </div>
    </main>
  );
}
