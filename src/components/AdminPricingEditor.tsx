import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { usePricingPlans } from '@/hooks/usePricingPlans';
import { PRICING_PLANS, PricingPlan } from '@/lib/pricing';

export function AdminPricingEditor() {
  const { plans, reload } = usePricingPlans();
  const [draft, setDraft] = useState<PricingPlan[]>([]);
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => { setDraft(plans); }, [plans]);

  const update = (id: string, key: 'priceInr' | 'priceUsd', value: string) =>
    setDraft((d) => d.map((p) => (p.id === id ? { ...p, [key]: Number(value) } : p)));

  const save = async (plan: PricingPlan, index: number) => {
    if (!(plan.priceInr >= 0) || !(plan.priceUsd >= 0)) {
      toast({ title: 'Invalid price', description: 'Prices must be 0 or more.', variant: 'destructive' });
      return;
    }
    setSaving(plan.id);
    const { error } = await (supabase as any).from('subscription_plans').upsert({
      id: plan.id, name: plan.name, duration: plan.duration,
      price_inr: plan.priceInr, price_usd: plan.priceUsd,
      featured: Boolean(plan.featured), free: Boolean(plan.free), sort_order: index,
      updated_at: new Date().toISOString(),
    });
    setSaving(null);
    if (error) toast({ title: 'Could not save', description: error.message, variant: 'destructive' });
    else { toast({ title: 'Price updated', description: `${plan.name} saved.` }); void reload(); }
  };

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {(draft.length ? draft : PRICING_PLANS).map((plan, i) => (
        <Card key={plan.id}>
          <CardHeader className="pb-2"><CardTitle className="text-base">{plan.name} <span className="text-xs font-normal text-muted-foreground">· {plan.duration}</span></CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-muted-foreground">₹ INR
                <Input type="number" min={0} value={plan.priceInr} onChange={(e) => update(plan.id, 'priceInr', e.target.value)} />
              </label>
              <label className="text-xs text-muted-foreground">$ USD
                <Input type="number" min={0} step="0.01" value={plan.priceUsd} onChange={(e) => update(plan.id, 'priceUsd', e.target.value)} />
              </label>
            </div>
            <Button size="sm" className="w-full" disabled={saving === plan.id} onClick={() => void save(plan, i)}>
              {saving === plan.id ? 'Saving…' : 'Save'}
            </Button>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
