import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

/** Pro = admin role or an active non-free subscription (checked server-side via RLS-scoped reads). */
export function useUserPlan() {
  const { user } = useAuth();
  const [isPro, setIsPro] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    if (!user) { setIsPro(false); setIsAdmin(false); setLoading(false); return; }
    setLoading(true);
    (async () => {
      const db = supabase as any;
      const [{ data: role }, { data: subs }] = await Promise.all([
        db.from('user_roles').select('role').eq('user_id', user.id).eq('role', 'admin').maybeSingle(),
        db.from('user_subscriptions').select('plan_code,status,ends_at').eq('user_id', user.id),
      ]);
      const now = Date.now();
      const activeSub = (subs ?? []).some((s: any) =>
        s.status === 'active' && s.plan_code !== 'free' && (!s.ends_at || new Date(s.ends_at).getTime() > now));
      if (!cancelled) {
        setIsAdmin(Boolean(role));
        setIsPro(Boolean(role) || activeSub);
        setLoading(false);
      }
    })().catch(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [user]);

  return { isPro, isAdmin, loading };
}

/** Free users may only add tasks in High priority. */
export const isPriorityLocked = (priority: 'high' | 'medium' | 'low', isPro: boolean) => !isPro && priority !== 'high';
