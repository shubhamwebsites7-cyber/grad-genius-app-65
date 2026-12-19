import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

type PlanSnapshot = { isPro: boolean; isAdmin: boolean; checkedAt: number };
type PlanState = PlanSnapshot & { userId: string | null; loading: boolean };

const memoryPlanCache = new Map<string, PlanSnapshot>();
const planStorageKey = (userId: string) => `directionless_plan_${userId}`;

function readPlanCache(userId: string | null): PlanSnapshot | null {
  if (!userId) return null;
  const inMemory = memoryPlanCache.get(userId);
  if (inMemory) return inMemory;
  try {
    const stored = localStorage.getItem(planStorageKey(userId));
    if (!stored) return null;
    const parsed = JSON.parse(stored) as PlanSnapshot;
    if (typeof parsed.isPro !== 'boolean' || typeof parsed.isAdmin !== 'boolean') return null;
    memoryPlanCache.set(userId, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function writePlanCache(userId: string, snapshot: PlanSnapshot) {
  memoryPlanCache.set(userId, snapshot);
  try {
    localStorage.setItem(planStorageKey(userId), JSON.stringify(snapshot));
  } catch {
    // The in-memory cache still removes flicker when storage is unavailable.
  }
}

/** Pro = admin or an active paid subscription; cached values only seed the UI while it refreshes. */
export function useUserPlan() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const cachedPlan = useMemo(() => readPlanCache(userId), [userId]);
  const [resolved, setResolved] = useState<PlanState>(() => ({
    userId,
    isPro: cachedPlan?.isPro ?? false,
    isAdmin: cachedPlan?.isAdmin ?? false,
    checkedAt: cachedPlan?.checkedAt ?? 0,
    loading: Boolean(userId && !cachedPlan),
  }));
  // Derive the new account's cached state during render, so account/page switches never
  // briefly reuse another user's plan or show a locked state before the effect runs.
  const current = resolved.userId === userId ? resolved : {
    userId,
    isPro: cachedPlan?.isPro ?? false,
    isAdmin: cachedPlan?.isAdmin ?? false,
    checkedAt: cachedPlan?.checkedAt ?? 0,
    loading: Boolean(userId && !cachedPlan),
  };

  useEffect(() => {
    let cancelled = false;
    if (!userId) {
      setResolved({ userId: null, isPro: false, isAdmin: false, checkedAt: 0, loading: false });
      return;
    }
    const cached = readPlanCache(userId);
    setResolved({
      userId,
      isPro: cached?.isPro ?? false,
      isAdmin: cached?.isAdmin ?? false,
      checkedAt: cached?.checkedAt ?? 0,
      loading: !cached,
    });
    (async () => {
      const db = supabase as any;
      const [roleResult, subResult] = await Promise.all([
        db.from('user_roles').select('role').eq('user_id', userId).eq('role', 'admin').maybeSingle(),
        db.from('user_subscriptions').select('plan_code,status,ends_at').eq('user_id', userId),
      ]);
      if (roleResult.error) throw roleResult.error;
      if (subResult.error) throw subResult.error;
      const now = Date.now();
      const activeSub = (subResult.data ?? []).some((s: any) =>
        s.status === 'active' && s.plan_code !== 'free' && (!s.ends_at || new Date(s.ends_at).getTime() > now));
      const isAdmin = Boolean(roleResult.data);
      const snapshot = { isAdmin, isPro: isAdmin || activeSub, checkedAt: now };
      writePlanCache(userId, snapshot);
      if (!cancelled) {
        setResolved({ userId, ...snapshot, loading: false });
      }
    })().catch(() => {
      if (!cancelled) setResolved({
        userId,
        isPro: cached?.isPro ?? false,
        isAdmin: cached?.isAdmin ?? false,
        checkedAt: cached?.checkedAt ?? 0,
        loading: false,
      });
    });
    return () => { cancelled = true; };
  }, [userId]);

  return { isPro: current.isPro, isAdmin: current.isAdmin, loading: current.loading };
}

/** Free users may only add tasks in High priority. */
export { isPriorityLocked } from '@/lib/plan-gating';
