import { useEffect, useMemo, useRef, useState } from 'react';
import { format, subDays, subMonths, eachDayOfInterval, eachWeekOfInterval, endOfWeek } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Play, Pause, RotateCcw, ChevronLeft, ChevronRight, CalendarIcon, Timer as TimerIcon, Check, ArrowRight, VolumeX } from 'lucide-react';
import { addDays } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useUserPlan } from '@/hooks/useUserPlan';
import { toast } from '@/hooks/use-toast';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Legend, Tooltip, CartesianGrid } from 'recharts';
import { notifyEvent } from '@/lib/notifications/scheduler';
import { playFocusCompleteAlert, playBreakCompleteAlert, stopCompletionAlert } from '@/lib/notifications/alert';

type Priority = 'high' | 'medium' | 'low';
type Category = Priority | 'break';

interface Task {
  id: string;
  title: string;
  priority: Priority;
  completed: boolean;
  date: string;
}

interface PomoSession {
  id: string;
  task_id: string | null;
  priority: Category;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  date: string;
}

const PRESETS = {
  classic: { work: 25 * 60, break: 5 * 60, label: '25 / 5' },
  long: { work: 50 * 60, break: 10 * 60, label: '50 / 10' },
} as const;
type PresetKey = keyof typeof PRESETS;

const CATEGORY_COLOR: Record<Category, string> = {
  high: '#ef4444',
  medium: '#eab308',
  low: '#22c55e',
  break: '#3b82f6',
};

const fmtMs = (ms: number) => {
  const totalMs = Math.max(0, ms);
  const m = Math.floor(totalMs / 60000).toString().padStart(2, '0');
  const s = Math.floor((totalMs % 60000) / 1000).toString().padStart(2, '0');
  const cs = Math.floor((totalMs % 1000) / 10).toString().padStart(2, '0');
  return `${m}:${s}.${cs}`;
};

function CircularTimer({
  totalMs,
  remainingMs,
  mode,
}: {
  totalMs: number;
  remainingMs: number;
  mode: 'work' | 'break' | 'idle';
}) {
  const size = 240;
  const stroke = 10;
  const rings = [
    { r: (size - stroke) / 2, color: mode === 'break' ? '#ef4444' : '#22c55e', progress: totalMs > 0 ? 1 - remainingMs / totalMs : 0 },
    { r: (size - stroke) / 2 - (stroke + 4), color: '#3b82f6', progress: 1 - ((remainingMs % 60000) / 60000) },
  ];
  return (
    <svg width={size} height={size} className="mx-auto">
      {rings.map((ring, i) => {
        const c = 2 * Math.PI * ring.r;
        const dash = c * ring.progress;
        return (
          <g key={i}>
            <circle cx={size / 2} cy={size / 2} r={ring.r} stroke="hsl(var(--muted))" strokeWidth={stroke} fill="none" />
            <circle
              cx={size / 2}
              cy={size / 2}
              r={ring.r}
              stroke={ring.color}
              strokeWidth={stroke}
              fill="none"
              strokeDasharray={`${dash} ${c - dash}`}
              strokeDashoffset={c / 4}
              strokeLinecap="round"
            />
          </g>
        );
      })}
      <text x="50%" y="48%" textAnchor="middle" className="fill-foreground" fontSize="30" fontWeight="700" style={{ fontVariantNumeric: 'tabular-nums' }}>
        {fmtMs(remainingMs)}
      </text>
      <text x="50%" y="60%" textAnchor="middle" className="fill-muted-foreground" fontSize="12">
        {mode === 'break' ? 'Break' : mode === 'work' ? 'Focus' : 'Ready'} · mm:ss.cs
      </text>
    </svg>
  );
}

// Fraction of the day already elapsed (0-1) when viewing today, else null.
const dayElapsedFraction = (ds: string): number | null => {
  if (ds !== format(new Date(), 'yyyy-MM-dd')) return null;
  const d = new Date();
  return (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / 86400;
};

function DayRing({ sessions, dateStr }: { sessions: PomoSession[]; dateStr: string }) {
  const size = 390;
  const stroke = 22;
  const r = (size - stroke) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const dayStart = new Date(`${dateStr}T00:00:00`).getTime();
  const dayMs = 24 * 60 * 60 * 1000;
  const [elapsedFrac, setElapsedFrac] = useState<number | null>(() => dayElapsedFraction(dateStr));
  const highlightedBlock = elapsedFrac === null ? null : new Date().getHours();

  // Keep the "day over" fade in sync with the current time (refresh every 30s).
  useEffect(() => {
    setElapsedFrac(dayElapsedFraction(dateStr));
    const id = window.setInterval(() => setElapsedFrac(dayElapsedFraction(dateStr)), 30_000);
    return () => window.clearInterval(id);
  }, [dateStr]);

  const arcs = sessions
    .filter((s) => s.date === dateStr)
    .map((s) => {
      const rawStart = (new Date(s.started_at).getTime() - dayStart) / dayMs;
      const rawEnd = (new Date(s.started_at).getTime() + s.duration_seconds * 1000 - dayStart) / dayMs;
      const start = Math.min(1, Math.max(0, rawStart));
      const end = Math.min(1, Math.max(0, rawEnd));
      return { start, end, color: CATEGORY_COLOR[s.priority] };
    })
    .filter((a) => a.end > a.start);

  const polar = (frac: number) => {
    const a = -Math.PI / 2 + frac * 2 * Math.PI;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  };
  const arcPath = (s: number, e: number) => {
    if (e <= s) return '';
    const p1 = polar(s);
    const p2 = polar(e);
    const large = e - s > 0.5 ? 1 : 0;
    return `M ${p1.x} ${p1.y} A ${r} ${r} 0 ${large} 1 ${p2.x} ${p2.y}`;
  };

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="mx-auto w-full max-w-[390px] h-auto">
      <circle cx={cx} cy={cy} r={r} stroke="hsl(var(--muted))" strokeWidth={stroke} fill="none" />
      {arcs.map((a, i) => (
        <path key={i} d={arcPath(a.start, a.end)} stroke={a.color} strokeWidth={stroke} fill="none" strokeLinecap="butt" />
      ))}
      {/* Subtle shade over the ring for the part of today already over */}
      {elapsedFrac !== null && elapsedFrac > 0 && (
        <path d={arcPath(0, elapsedFrac)} stroke="hsl(var(--muted-foreground))" strokeWidth={stroke} fill="none" opacity={0.12} />
      )}
      {/* Minute dots */}
      {Array.from({ length: 1440 }).map((_, m) => {
        const p = polar(m / 1440);
        const isHour = m % 60 === 0;
        const passed = elapsedFrac !== null && m / 1440 <= elapsedFrac;
        return (
          <circle
            key={m}
            cx={p.x}
            cy={p.y}
            r={isHour ? 1.2 : 0.4}
            className={isHour ? 'fill-foreground/60' : 'fill-muted-foreground/40'}
            opacity={passed ? 0.4 : undefined}
          />
        );
      })}
      {/* One continuous outline encloses the active three-hour block without per-hour circles or fill. */}
      {highlightedBlock !== null && (() => {
        const tr = r - stroke / 2 - 10;
        const outerRadius = tr + 9;
        const innerRadius = tr - 9;
        // Span from just inside the block's first hour to just inside the next block's first hour from hour 0 to hour 3.
        const startAngle = -Math.PI / 2 + (highlightedBlock / 24) * 2 * Math.PI;
        const endAngle = -Math.PI / 2 + ((highlightedBlock + 1) / 24) * 2 * Math.PI;
        const point = (radius: number, angle: number) => ({
          x: cx + radius * Math.cos(angle),
          y: cy + radius * Math.sin(angle),
        });
        const startOuter = point(outerRadius, startAngle);
        const endOuter = point(outerRadius, endAngle);
        const endInner = point(innerRadius, endAngle);
        const startInner = point(innerRadius, startAngle);
        const outline = [
          `M ${startOuter.x} ${startOuter.y}`,
          `A ${outerRadius} ${outerRadius} 0 0 1 ${endOuter.x} ${endOuter.y}`,
          `A 9 9 0 0 1 ${endInner.x} ${endInner.y}`,
          `A ${innerRadius} ${innerRadius} 0 0 0 ${startInner.x} ${startInner.y}`,
          `A 9 9 0 0 1 ${startOuter.x} ${startOuter.y}`,
          'Z',
        ].join(' ');

        return <path d={outline} className="fill-none stroke-primary" strokeWidth="1.25" strokeLinejoin="round" />;
      })()}
      {/* Hour numbers 0-23, placed inside the ring.
          Hours already over today get a slight blur/fade so the elapsed day reads at a glance. */}
      {Array.from({ length: 24 }).map((_, h) => {
        const a = -Math.PI / 2 + (h / 24) * 2 * Math.PI;
        const tr = r - stroke / 2 - 10;
        const x = cx + tr * Math.cos(a);
        const y = cy + tr * Math.sin(a);
        const passed = elapsedFrac !== null && (h + 1) / 24 <= elapsedFrac;
        return (
          <text
            key={h}
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize="8"
            className="fill-foreground"
            style={{
              filter: passed ? 'blur(0.6px)' : undefined,
              opacity: passed ? 0.45 : elapsedFrac !== null && h / 24 <= elapsedFrac ? 0.7 : 1,
            }}
          >
            {h}
          </text>
        );
      })}
      {(() => {
        const total = Math.max(0, Math.round(arcs.reduce((acc, a) => acc + (a.end - a.start) * 24 * 60, 0)));
        const h = Math.floor(total / 60);
        const m = total % 60;
        const label = h > 0 ? `${h} ${h === 1 ? 'Hour' : 'Hours'} ${m} ${m === 1 ? 'Minute' : 'Minutes'}` : `${m} ${m === 1 ? 'Minute' : 'Minutes'}`;
        return (
          <text x="50%" y="48%" textAnchor="middle" className="fill-foreground" fontSize={h > 0 ? 15 : 20} fontWeight="700">
            {label}
          </text>
        );
      })()}
      <text x="50%" y="58%" textAnchor="middle" className="fill-muted-foreground" fontSize="11">
        tracked today
      </text>
    </svg>
  );
}

export default function Pomodoro() {
  const { user } = useAuth();
  const { isPro } = useUserPlan();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [preset, setPreset] = useState<PresetKey>('classic');
  const [mode, setMode] = useState<'work' | 'break' | 'idle'>('idle');
  const [running, setRunning] = useState(false);
  const [alarmRinging, setAlarmRinging] = useState(false);
  const [remainingMs, setRemainingMs] = useState(PRESETS.classic.work * 1000);
  const intervalStartRef = useRef<number | null>(null);
  const tickRef = useRef<number | null>(null);
  const activeStartedAtRef = useRef<number | null>(null);
  const phaseStartedAtRef = useRef<number | null>(null);
  const accumulatedMsRef = useRef(0);
  const phaseCategoryRef = useRef<Category | null>(null);
  const phaseTaskIdRef = useRef<string | null>(null);
  const completionGuardRef = useRef(false);

  const [viewDate, setViewDate] = useState<Date>(new Date());
  const [sessions, setSessions] = useState<PomoSession[]>([]);
  const [daySessions, setDaySessions] = useState<PomoSession[]>([]);
  const [weekData, setWeekData] = useState<any[]>([]);
  const [chartPeriod, setChartPeriod] = useState<'7d' | '1m' | '3m'>('7d');
  const [chartOffset, setChartOffset] = useState(0);

  const total = mode === 'break' ? PRESETS[preset].break : PRESETS[preset].work;
  const totalMs = total * 1000;
  const selectedTask = tasks.find((t) => t.id === selectedTaskId) || null;

  // Fetch today's tasks
  useEffect(() => {
    if (!user) return;
    const today = format(new Date(), 'yyyy-MM-dd');
    supabase
      .from('tasks')
      .select('*')
      .eq('user_id', user.id)
      .eq('date', today)
      .order('created_at')
      .then(({ data }) => setTasks(((data || []) as Task[])));
  }, [user]);

  // Fetch sessions and aggregate based on selected chart period
  const fetchSessions = async () => {
    if (!user) return;
    try {
      const daysCount = chartPeriod === '7d' ? 7 : chartPeriod === '1m' ? 30 : 90;
      const today = subDays(new Date(), chartOffset * daysCount);
      const startDate = subDays(today, daysCount - 1);
      const groupMode = 'day' as 'day' | 'week';
      const { data, error } = await (supabase as any)
        .from('pomodoro_sessions')
        .select('*')
        .eq('user_id', user.id)
        .gte('date', format(startDate, 'yyyy-MM-dd'))
        .lte('date', format(today, 'yyyy-MM-dd'))
        .limit(5000);
      if (error) throw error;
      const rows = (data || []) as PomoSession[];
      setSessions(rows);

      const sumCat = (subset: PomoSession[], cat: Category) =>
        subset.filter((r) => r.priority === cat).reduce((a, r) => a + r.duration_seconds, 0) / 3600;

      if (groupMode === 'day') {
        const days = eachDayOfInterval({ start: startDate, end: today });
        setWeekData(
          days.map((d) => {
            const ds = format(d, 'yyyy-MM-dd');
            const subset = rows.filter((r) => r.date === ds);
            return {
              dateKey: ds,
              label: format(d, 'dd'),
              fullDate: format(d, 'MMM dd, yyyy'),
              high: +sumCat(subset, 'high').toFixed(2),
              medium: +sumCat(subset, 'medium').toFixed(2),
              low: +sumCat(subset, 'low').toFixed(2),
              break: +sumCat(subset, 'break').toFixed(2),
            };
          })
        );
      } else {
        const weeks = eachWeekOfInterval({ start: startDate, end: today });
        setWeekData(
          weeks.map((wkStart, idx) => {
            const wkEnd = endOfWeek(wkStart);
            const subset = rows.filter((r) => {
              const d = new Date(r.date);
              return d >= wkStart && d <= wkEnd;
            });
            return {
              label: `${format(wkStart, 'MMM')} ${format(wkStart, 'dd')}`,
              key: `${idx}-${format(wkStart, 'yyyy-MM-dd')}`,
              high: +sumCat(subset, 'high').toFixed(2),
              medium: +sumCat(subset, 'medium').toFixed(2),
              low: +sumCat(subset, 'low').toFixed(2),
              break: +sumCat(subset, 'break').toFixed(2),
            };
          })
        );
      }
    } catch (e) {
      console.error('fetchSessions error', e);
      setWeekData([]);
    }
  };

  useEffect(() => {
    fetchSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, chartPeriod, chartOffset]);

  const [calendarOpen, setCalendarOpen] = useState(false);

  // Fetch sessions for the 24h timeline of the selected viewDate
  useEffect(() => {
    if (!user) return;
    const ds = format(viewDate, 'yyyy-MM-dd');
    (supabase as any)
      .from('pomodoro_sessions')
      .select('*')
      .eq('user_id', user.id)
      .eq('date', ds)
      .then(({ data }: any) => setDaySessions((data || []) as PomoSession[]));
  }, [user, viewDate, sessions]);

  // Timer ticking
  useEffect(() => {
    if (!running) {
      if (tickRef.current) window.clearInterval(tickRef.current);
      return;
    }
    let last = performance.now();
    tickRef.current = window.setInterval(() => {
      const now = performance.now();
      const delta = now - last;
      last = now;
      setRemainingMs((r) => {
        const next = r - delta;
        if (next <= 0) {
          handleIntervalComplete();
          return 0;
        }
        return next;
      });
    }, 50);
    return () => {
      if (tickRef.current) window.clearInterval(tickRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, mode, preset]);

  const recordSession = async (cat: Category, durationSec: number, startedAt: Date, endedAt: Date) => {
    if (!user) return false;
    const { error } = await (supabase as any).from('pomodoro_sessions').insert([
      {
        user_id: user.id,
        task_id: cat === 'break' ? null : phaseTaskIdRef.current,
        priority: cat,
        started_at: startedAt.toISOString(),
        ended_at: endedAt.toISOString(),
        duration_seconds: durationSec,
        date: format(startedAt, 'yyyy-MM-dd'),
      },
    ]);
    if (error) {
      toast({ title: 'Could not save session', description: error.message, variant: 'destructive' });
      return false;
    }
    await fetchSessions();
    return true;
  };

  const clearPhaseTracking = () => {
    activeStartedAtRef.current = null;
    phaseStartedAtRef.current = null;
    accumulatedMsRef.current = 0;
    phaseCategoryRef.current = null;
    phaseTaskIdRef.current = null;
    intervalStartRef.current = null;
  };

  const getTrackedMs = () => accumulatedMsRef.current + (
    activeStartedAtRef.current ? Date.now() - activeStartedAtRef.current : 0
  );

  const savePartialSession = async () => {
    const category = phaseCategoryRef.current;
    const phaseStartedAt = phaseStartedAtRef.current;
    if (!category || !phaseStartedAt) return false;

    const durationSec = Math.floor(getTrackedMs() / 1000);
    const endedAt = new Date();
    if (durationSec < 5 * 60) {
      clearPhaseTracking();
      return false;
    }

    const saved = await recordSession(
      category,
      durationSec,
      new Date(endedAt.getTime() - durationSec * 1000),
      endedAt,
    );
    if (saved && category !== 'break') void notifyEvent('focus-session-saved', user?.id);
    clearPhaseTracking();
    return saved;
  };

  const handleIntervalComplete = async () => {
    if (completionGuardRef.current) return;
    completionGuardRef.current = true;
    setRunning(false);
    const finishedMode = mode;
    const cat: Category = finishedMode === 'break' ? 'break' : (selectedTask?.priority || 'low');
    const endedAt = new Date();
    const durationSec = Math.max(1, Math.floor(getTrackedMs() / 1000));
    await recordSession(cat, durationSec, new Date(endedAt.getTime() - durationSec * 1000), endedAt);
    clearPhaseTracking();
    if (finishedMode === 'work') {
      setMode('break');
      setRemainingMs(PRESETS[preset].break * 1000);
      toast({ title: 'Focus complete', description: 'Time for a break!' });
      playFocusCompleteAlert();
      setAlarmRinging(true);
      void notifyEvent('pomodoro-complete', user?.id);
    } else {
      setMode('idle');
      setRemainingMs(PRESETS[preset].work * 1000);
      toast({ title: 'Break done', description: 'Ready for next pomodoro.' });
      playBreakCompleteAlert();
      setAlarmRinging(true);
      void notifyEvent('break-complete', user?.id);
    }
    completionGuardRef.current = false;
  };

  const start = () => {
    stopCompletionAlert();
    setAlarmRinging(false);
    const startingMode = mode === 'idle' ? 'work' : mode;
    if (mode === 'idle') {
      if (!selectedTaskId) {
        toast({ title: 'Pick a task', description: 'Select a task to focus on.', variant: 'destructive' });
        return;
      }
      setMode('work');
      setRemainingMs(PRESETS[preset].work * 1000);
    }
    const now = Date.now();
    const isNewPhase = !phaseStartedAtRef.current;
    if (!phaseStartedAtRef.current) phaseStartedAtRef.current = now;
    activeStartedAtRef.current = now;
    phaseCategoryRef.current = startingMode === 'break' ? 'break' : (selectedTask?.priority || 'low');
    phaseTaskIdRef.current = startingMode === 'break' ? null : selectedTaskId;
    intervalStartRef.current = Date.now();
    setRunning(true);
    if (isNewPhase && startingMode === 'work') void notifyEvent('focus-started', user?.id);
  };
  const pause = () => {
    if (activeStartedAtRef.current) {
      accumulatedMsRef.current += Date.now() - activeStartedAtRef.current;
      activeStartedAtRef.current = null;
    }
    setRunning(false);
  };
  const reset = async () => {
    setRunning(false);
    await savePartialSession();
    setMode('idle');
    setRemainingMs(PRESETS[preset].work * 1000);
  };

  const skipPhase = async () => {
    setRunning(false);
    const saved = await savePartialSession();
    const nextMode = mode === 'break' ? 'work' : 'break';
    setMode(nextMode);
    setRemainingMs((nextMode === 'break' ? PRESETS[preset].break : PRESETS[preset].work) * 1000);
    toast({
      title: nextMode === 'break' ? 'Break started' : 'Focus started',
      description: saved ? 'Your completed time was added to the timeline.' : 'The timer is ready when you are.',
    });
  };

  useEffect(() => {
    if (mode === 'idle') setRemainingMs(PRESETS[preset].work * 1000);
  }, [preset, mode]);

  // Save any elapsed focus/break time when the user leaves the page (5-minute rule still applies).
  useEffect(() => {
    return () => {
      stopCompletionAlert();
      void savePartialSession();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const completeSelectedTask = async () => {
    if (!selectedTask) return;
    const { error } = await supabase.from('tasks').update({ completed: !selectedTask.completed }).eq('id', selectedTask.id);
    if (error) {
      toast({ title: 'Error', description: 'Failed to update task', variant: 'destructive' });
      return;
    }
    setTasks((prev) => prev.map((t) => (t.id === selectedTask.id ? { ...t, completed: !t.completed } : t)));
  };

  const priorityDot = (p: Priority) =>
    p === 'high' ? 'bg-red-500' : p === 'medium' ? 'bg-yellow-500' : 'bg-green-500';

  const viewDateStr = format(viewDate, 'yyyy-MM-dd');

  return (
    <div className="min-h-screen bg-background p-2 sm:p-4 max-w-6xl mx-auto pb-20">
      <div className="flex items-center justify-between mb-4 sm:mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold flex items-center gap-2">
            <TimerIcon className="h-6 w-6 text-primary" /> Pomodoro
          </h1>
          <p className="text-muted-foreground text-sm">Focus and track your time</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* Timer card */}
        <Card>
          <CardHeader>
            <CardTitle>Focus Timer</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm font-medium mb-2 block">Task</label>
              <div className="flex items-center gap-2 rounded-xl border bg-card/60 px-3 py-1.5">
                <Select value={selectedTaskId ?? ''} onValueChange={(v) => setSelectedTaskId(v || null)}>
                  <SelectTrigger className="h-8 flex-1 border-0 bg-transparent px-0 shadow-none focus:ring-0 focus:ring-offset-0">
                    <SelectValue placeholder="Choose a task..." />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    {tasks.length === 0 && (
                      <div className="px-3 py-2 text-sm text-muted-foreground">No tasks for today</div>
                    )}
                    {tasks.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        <span className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${priorityDot(t.priority)}`} />
                          <span className={t.completed ? 'line-through text-muted-foreground' : ''}>{t.title}</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedTask && (
                  <Checkbox
                    checked={selectedTask.completed}
                    onCheckedChange={completeSelectedTask}
                    className="h-4 w-4 shrink-0 rounded-sm"
                    aria-label={selectedTask.completed ? 'Mark incomplete' : 'Mark complete'}
                  />
                )}
              </div>
            </div>

            <div>
              <label className="text-sm font-medium mb-2 block">Preset</label>
              <Select value={preset} onValueChange={(v) => setPreset(v as PresetKey)} disabled={running}>
                <SelectTrigger className="border-0 shadow-none bg-muted/50 focus:ring-0 focus:ring-offset-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="classic">25 min work / 5 min break</SelectItem>
                  <SelectItem value="long">50 min work / 10 min break</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <CircularTimer totalMs={totalMs} remainingMs={remainingMs} mode={mode} />

            <div className="flex gap-2 justify-center">
              {!running ? (
                <Button onClick={start}>
                  <Play className="h-4 w-4 mr-1" /> Start
                </Button>
              ) : (
                <Button onClick={pause} variant="secondary">
                  <Pause className="h-4 w-4 mr-1" /> Pause
                </Button>
              )}
              <Button onClick={reset} variant="outline">
                <RotateCcw className="h-4 w-4 mr-1" /> Reset
              </Button>
              <Button
                onClick={skipPhase}
                variant="outline"
                size="icon"
                aria-label={mode === 'break' ? 'Skip to focus' : 'Skip to break'}
                title={mode === 'break' ? 'Skip to focus' : 'Skip to break'}
              >
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
            {alarmRinging && (
              <Button
                onClick={() => { stopCompletionAlert(); setAlarmRinging(false); }}
                variant="destructive"
                className="mx-auto flex"
              >
                <VolumeX className="mr-2 h-4 w-4" /> Stop alarm
              </Button>
            )}
          </CardContent>
        </Card>

        {/* Day ring */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <CardTitle>24h Timeline</CardTitle>
              </div>
              <div className="inline-flex items-center gap-0.5 rounded-md bg-muted px-1 py-0.5 text-xs">
                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setViewDate(addDays(viewDate, -1))} aria-label="Previous day">
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <span className="px-1 tabular-nums whitespace-nowrap">{format(viewDate, 'MMM do, yyyy')}</span>
                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setViewDate(addDays(viewDate, 1))} aria-label="Next day">
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
                <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                  <PopoverTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-6 w-6" aria-label="Open calendar">
                      <CalendarIcon className="h-3.5 w-3.5" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="center" sideOffset={6} className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={viewDate}
                      onSelect={(d) => { if (d) { setViewDate(d); setCalendarOpen(false); } }}
                      className="p-3 pointer-events-auto"
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </div>
          </CardHeader>
          <CardContent className="min-h-[440px] flex flex-col items-center justify-center">
            <DayRing sessions={daySessions} dateStr={viewDateStr} />
            <div className="flex flex-wrap gap-3 justify-center mt-4 text-xs">
              {(['high', 'medium', 'low', 'break'] as const).map((c) => (
                <span key={c} className="flex items-center gap-1.5 capitalize">
                  <span className="h-3 w-3 rounded-sm" style={{ background: CATEGORY_COLOR[c] }} />
                  {c}
                </span>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Time analytics chart */}
      <Card className="mt-4 sm:mt-6">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <CardTitle>
              {chartPeriod === '7d' ? '1 Week' : chartPeriod === '1m' ? '1 Month' : '3 Months'}
            </CardTitle>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setChartOffset((o) => o + 1)} aria-label="Previous period">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Select value={chartPeriod} onValueChange={(v) => { setChartPeriod(v as typeof chartPeriod); setChartOffset(0); }}>
                <SelectTrigger className="w-[120px] border-0 shadow-none bg-muted/50 focus:ring-0 focus:ring-offset-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="7d">1 Week</SelectItem>
                  <SelectItem value="1m" disabled={!isPro}>1 Month {!isPro && '🔒 Pro'}</SelectItem>
                  <SelectItem value="3m" disabled={!isPro}>3 Months {!isPro && '🔒 Pro'}</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="ghost" size="icon" className="h-8 w-8" disabled={chartOffset === 0} onClick={() => setChartOffset((o) => Math.max(0, o - 1))} aria-label="Next period">
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <div className="flex items-center justify-end gap-3 text-xs text-muted-foreground pt-1 flex-wrap">
            {(['high', 'medium', 'low', 'break'] as Category[]).map((c) => (
              <div key={c} className="flex items-center gap-1.5 capitalize">
                <span className="w-2.5 h-2.5 rounded-sm" style={{ background: CATEGORY_COLOR[c] }} /> {c}
              </div>
            ))}
          </div>
        </CardHeader>
        <CardContent className="px-1 pb-2 sm:px-2 sm:pb-4">
          <div className="flex">
            <div className="w-10 shrink-0 h-72 select-none pointer-events-none outline-none [&_*]:outline-none">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={[{ y: 'a', v: 0 }]} margin={{ top: 10, right: 0, left: 0, bottom: 10 }}>
                  <XAxis dataKey="y" height={30} tick={false} axisLine={false} tickLine={false} />
                  <YAxis width={36} domain={[0, 10]} ticks={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]} interval={0} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
                  <Bar dataKey="v" fill="transparent" isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          <div key={`${chartPeriod}-${chartOffset}`} className="flex-1 min-w-0 overflow-x-auto [&_.recharts-wrapper_*]:outline-none [&_.recharts-surface]:outline-none">
            <div style={weekData.length <= 7 ? { width: '100%' } : { minWidth: `${weekData.length * 36}px` }} className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weekData} margin={{ top: 10, right: 8, left: 8, bottom: 10 }} barCategoryGap="22%">
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} vertical={false} />
                  <XAxis dataKey="dateKey" tickFormatter={(v: string) => (v ? v.slice(8) : '')} tick={{ fontSize: 11 }} interval={0} height={30} />
                  <YAxis hide domain={[0, 10]} ticks={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]} interval={0} allowDataOverflow />
                  <Tooltip
                    cursor={false}
                    contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 12 }}
                    labelStyle={{ color: 'hsl(var(--foreground))' }}
                    labelFormatter={(_, p: any) => p?.[0]?.payload?.fullDate ?? ''}
                    formatter={(v: number, name: string) => [`${Number(v).toFixed(2)}h`, name]}
                  />
                  <Bar dataKey="high" stackId="a" fill={CATEGORY_COLOR.high} maxBarSize={38} />
                  <Bar dataKey="medium" stackId="a" fill={CATEGORY_COLOR.medium} maxBarSize={38} />
                  <Bar dataKey="low" stackId="a" fill={CATEGORY_COLOR.low} maxBarSize={38} />
                  <Bar dataKey="break" stackId="a" fill={CATEGORY_COLOR.break} maxBarSize={38} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          </div>
        </CardContent>
      </Card>

    </div>
  );
}