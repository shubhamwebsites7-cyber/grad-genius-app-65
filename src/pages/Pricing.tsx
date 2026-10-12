import { Link } from 'react-router-dom';
import { ArrowRight, Check, Clock3, Languages, Target, Timer, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PRICING_FEATURES, PRICING_PLANS } from '@/lib/pricing';

const featureIcons = [Target, Timer, Languages, Trophy];

const formatRupees = (amount: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);

export default function Pricing() {
  return (
    <main className="min-h-screen bg-background px-4 pb-16 pt-10 sm:px-6 sm:pt-16">
      <div className="mx-auto max-w-6xl">
        <div className="mb-10 flex flex-wrap items-center justify-between gap-4 border-b pb-6">
          <Link to="/" className="text-lg font-bold text-foreground">GoalGrip</Link>
          <Link to="/auth"><Button variant="outline" size="sm">Sign in</Button></Link>
        </div>

        <section className="mb-10 max-w-3xl">
          <p className="mb-3 flex items-center gap-2 text-sm font-medium text-primary"><Clock3 className="h-4 w-4" /> Simple plans</p>
          <h1 className="text-3xl font-bold sm:text-4xl">Choose your GoalGrip plan</h1>
          <p className="mt-3 max-w-2xl text-muted-foreground">
            Start with one free month, then choose the duration that works for you. Prices are shown in Indian rupees.
          </p>
        </section>

        <section aria-label="Plans" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PRICING_PLANS.map((plan) => (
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
                  <span className="text-3xl font-bold tabular-nums">{formatRupees(plan.priceInr)}</span>
                  <span className="text-sm text-muted-foreground">{plan.free ? 'for your first month' : plan.id === 'lifetime' ? 'one time' : `for ${plan.duration.toLowerCase()}`}</span>
                </p>
                <ul className="mb-6 flex-1 space-y-3">
                  {PRICING_FEATURES.map((feature, index) => {
                    const Icon = featureIcons[index];
                    return (
                      <li key={feature} className="flex items-start gap-2 text-sm">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                        <span>{feature}</span>
                        <Icon className="sr-only" />
                      </li>
                    );
                  })}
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

        <p className="mt-6 border-t pt-5 text-sm text-muted-foreground">
          Paid checkout is not available yet. No payment will be taken from this page.
        </p>
      </div>
    </main>
  );
}