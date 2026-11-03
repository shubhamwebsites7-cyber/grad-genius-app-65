import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { PRICING_PLANS, PricingPlan, rowToPlan } from '@/lib/pricing';

export function usePricingPlans() {
  const [plans, setPlans] = useState<PricingPlan[]>(PRICING_PLANS);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    const { data } = await (supabase as any).from('subscription_plans').select('*').order('sort_order');
    if (data && data.length) setPlans(data.map(rowToPlan));
    setLoading(false);
  }, []);

  useEffect(() => { void reload(); }, [reload]);
  return { plans, loading, reload };
}
