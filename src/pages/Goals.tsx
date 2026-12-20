import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addMonths, format } from 'date-fns';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  Pencil,
  Plus,
  StickyNote,
  Trash2,
} from 'lucide-react';
import type { Tables, TablesInsert } from '@/integrations/supabase/types';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

type JourneyRecord = Tables<'journey_records'>;
type JourneyStatus = 'completed' | 'ongoing' | 'planned';
type JourneyForm = {
  title: string;
  category: string;
  startYear: string;
  startMonth: string;
  endYear: string;
  endMonth: string;
  description: string;
  status: JourneyStatus;
};

const monthOptions = Array.from({ length: 12 }, (_, index) => ({
  value: String(index + 1),
  label: format(new Date(2024, index, 1), 'MMMM'),
}));

const emptyForm = (year = new Date().getFullYear()): JourneyForm => ({
  title: '',
  category: 'Personal Milestones',
  startYear: String(year),
  startMonth: '',
  endYear: '',
  endMonth: '',
  description: '',
  status: year < new Date().getFullYear() ? 'completed' : 'planned',
});

const isMonthValue = (value: string | null) => Boolean(value && /^\d{4}-\d{2}$/.test(value));
const parseMonthValue = (value: string) => {
  const [year, month] = value.split('-').map(Number);
  return { year, month };
};
const monthValue = (year: number, month: number) => `${year}-${String(month).padStart(2, '0')}`;
const monthIndex = (year: number, month: number) => year * 12 + month - 1;

function recordRange(record: JourneyRecord) {
  const start = record.start_month
    ? format(new Date(record.start_year, record.start_month - 1, 1), 'MMM yyyy')
    : String(record.start_year);
  if (record.end_year == null && record.status === 'ongoing') return `${start} · Ongoing`;
  if (record.end_year == null && record.end_month == null) return start;
  const endYear = record.end_year ?? record.start_year;
  const end = record.end_month
    ? format(new Date(endYear, record.end_month - 1, 1), 'MMM yyyy')
    : String(endYear);
  return start === end ? start : `${start} – ${end}`;
}

function statusStyle(status: string) {
  if (status === 'completed') return 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
  if (status === 'ongoing') return 'border-primary/25 bg-primary/10 text-primary';
  return 'border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300';
}

export default function Goals() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'journey' ? 'journey' : 'current';
  const now = new Date();
  const startValue = isMonthValue(searchParams.get('start'))
    ? searchParams.get('start')!
    : format(now, 'yyyy-MM');
  const endValue = isMonthValue(searchParams.get('end'))
    ? searchParams.get('end')!
    : format(addMonths(new Date(...Object.values(parseMonthValue(startValue)).map((n, i) => i === 1 ? n - 1 : n) as [number, number]), 2), 'yyyy-MM');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<JourneyRecord | null>(null);
  const [form, setForm] = useState<JourneyForm>(() => emptyForm());
  const [openYears, setOpenYears] = useState<Set<number>>(() => new Set());

  const recordsQuery = useQuery({
    queryKey: ['journey-records', user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('journey_records')
        .select('*')
        .eq('user_id', user!.id)
        .order('start_year', { ascending: false })
        .order('start_month', { ascending: false });
      if (error) throw error;
      return data as JourneyRecord[];
    },
  });
  const records = recordsQuery.data ?? [];

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Please sign in again to save this journey entry.');
      const startYear = Number(form.startYear);
      const startMonth = form.startMonth ? Number(form.startMonth) : null;
      const endYear = form.endYear ? Number(form.endYear) : null;
      const endMonth = form.endMonth ? Number(form.endMonth) : null;
      if (!form.title.trim()) throw new Error('Enter a title for this entry.');
      if (!Number.isInteger(startYear) || startYear < 1900 || startYear > 9999) throw new Error('Enter a valid start year.');
      if (endMonth && !endYear) throw new Error('Choose an end year when you select an end month.');
      if (endYear != null) {
        const startAt = monthIndex(startYear, startMonth ?? 1);
        const endAt = monthIndex(endYear, endMonth ?? 12);
        if (endAt < startAt) throw new Error('The end date must not be before the start date.');
      }

      const values: Omit<TablesInsert<'journey_records'>, 'user_id'> = {
        title: form.title.trim(),
        category: form.category.trim() || 'Personal Milestones',
        start_year: startYear,
        start_month: startMonth,
        end_year: endYear,
        end_month: endMonth,
        description: form.description.trim() || null,
        status: form.status,
      };
      if (editingRecord) {
        const { data, error } = await supabase
          .from('journey_records')
          .update(values)
          .eq('id', editingRecord.id)
          .eq('user_id', user.id)
          .select('*')
          .single();
        if (error) throw error;
        return data;
      }
      const { data, error } = await supabase
        .from('journey_records')
        .insert({ ...values, user_id: user.id })
        .select('*')
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['journey-records', user?.id] });
      setDialogOpen(false);
      setEditingRecord(null);
      toast({ title: 'Saved', description: 'Your journey entry has been saved.' });
    },
    onError: (error) => toast({ title: 'Could not save entry', description: error.message, variant: 'destructive' }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!user) throw new Error('Please sign in again to delete this entry.');
      const { error } = await supabase.from('journey_records').delete().eq('id', id).eq('user_id', user.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['journey-records', user?.id] });
      toast({ title: 'Entry removed', description: 'The journey entry was deleted.' });
    },
    onError: (error) => toast({ title: 'Could not delete entry', description: error.message, variant: 'destructive' }),
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: JourneyStatus }) => {
      if (!user) throw new Error('Please sign in again to update this entry.');
      const { error } = await supabase.from('journey_records').update({ status }).eq('id', id).eq('user_id', user.id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['journey-records', user?.id] }),
    onError: (error) => toast({ title: 'Could not update status', description: error.message, variant: 'destructive' }),
  });

  const currentRecords = useMemo(() => {
    const start = parseMonthValue(startValue);
    const end = parseMonthValue(endValue);
    const windowStart = monthIndex(start.year, start.month);
    const windowEnd = monthIndex(end.year, end.month);
    return records.filter((record) => {
      const recordStart = monthIndex(record.start_year, record.start_month ?? 1);
      const recordEnd = record.end_year != null
        ? monthIndex(record.end_year, record.end_month ?? 12)
        : record.status === 'ongoing' ? Number.POSITIVE_INFINITY : recordStart;
      return recordStart <= windowEnd && recordEnd >= windowStart;
    });
  }, [records, startValue, endValue]);

  const recordsByYear = useMemo(() => {
    const grouped = new Map<number, JourneyRecord[]>();
    records.forEach((record) => {
      const list = grouped.get(record.start_year) ?? [];
      list.push(record);
      grouped.set(record.start_year, list);
    });
    return grouped;
  }, [records]);
  const firstYear = Math.min(2000, ...records.map((record) => record.start_year));
  const lastYear = Math.max(now.getFullYear() + 5, ...records.map((record) => Math.max(record.start_year, record.end_year ?? record.start_year)));
  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, index) => lastYear - index);
  const completedCount = currentRecords.filter((record) => record.status === 'completed').length;

  const updateSearch = (updates: Record<string, string | null>) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      Object.entries(updates).forEach(([key, value]) => value == null ? next.delete(key) : next.set(key, value));
      return next;
    }, { replace: true });
  };

  const setStartPeriod = (value: string) => {
    if (!isMonthValue(value)) return;
    const start = parseMonthValue(value);
    updateSearch({ start: value, end: format(addMonths(new Date(start.year, start.month - 1, 1), 2), 'yyyy-MM') });
  };

  const openNewEntry = (year = now.getFullYear(), forCurrentPeriod = false) => {
    const defaults = emptyForm(year);
    if (forCurrentPeriod) {
      const start = parseMonthValue(startValue);
      const end = parseMonthValue(endValue);
      defaults.startYear = String(start.year);
      defaults.startMonth = String(start.month);
      defaults.endYear = String(end.year);
      defaults.endMonth = String(end.month);
      defaults.status = 'planned';
    }
    setEditingRecord(null);
    setForm(defaults);
    setDialogOpen(true);
  };

  const openEditEntry = (record: JourneyRecord) => {
    setEditingRecord(record);
    setForm({
      title: record.title,
      category: record.category || 'Personal Milestones',
      startYear: String(record.start_year),
      startMonth: record.start_month ? String(record.start_month) : '',
      endYear: record.end_year == null ? '' : String(record.end_year),
      endMonth: record.end_month == null ? '' : String(record.end_month),
      description: record.description ?? '',
      status: (['completed', 'ongoing', 'planned'].includes(record.status) ? record.status : 'planned') as JourneyStatus,
    });
    setDialogOpen(true);
  };

  const toggleYear = (year: number) => setOpenYears((previous) => {
    const next = new Set(previous);
    next.has(year) ? next.delete(year) : next.add(year);
    return next;
  });

  const renderRecord = (record: JourneyRecord, compact = false) => {
    const points = (record.description ?? '').split('\n').map((point) => point.trim()).filter(Boolean);
    return (
      <article key={record.id} className="rounded-xl bg-card/70 p-4 shadow-sm ring-1 ring-border/60">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-lg bg-primary/10 p-2 text-primary"><BookOpen className="h-4 w-4" /></div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold leading-snug">{record.title}</h3>
              <Badge variant="outline" className={statusStyle(record.status)}>{record.status}</Badge>
              {record.category && <Badge variant="secondary" className="font-normal">{record.category}</Badge>}
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
              <CalendarDays className="h-3.5 w-3.5" />{recordRange(record)}
            </p>
            {points.length > 0 && (
              <ul className={`mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground ${compact ? 'max-w-3xl' : ''}`}>
                {points.map((point, index) => <li key={`${record.id}-${index}`} className="whitespace-pre-wrap">{point}</li>)}
              </ul>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {record.status !== 'completed' && (
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Mark as completed" onClick={() => statusMutation.mutate({ id: record.id, status: 'completed' })}>
                <Check className="h-4 w-4" />
              </Button>
            )}
            <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Edit journey entry" onClick={() => openEditEntry(record)}>
              <Pencil className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" aria-label="Delete journey entry" onClick={() => {
              if (window.confirm(`Delete “${record.title}” from your journey?`)) deleteMutation.mutate(record.id);
            }}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </article>
    );
  };

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl space-y-5 bg-background p-3 pb-24 sm:p-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="mb-1 text-sm font-medium text-primary">Your timeline, your progress</p>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Goals &amp; Work Journey</h1>
          <p className="mt-1 text-sm text-muted-foreground">Capture what you are working toward and what you have accomplished.</p>
        </div>
        <Button asChild variant="outline" className="w-full sm:w-auto">
          <Link to="/dashboard/notes"><StickyNote className="mr-2 h-4 w-4" />Open Sticky Notes</Link>
        </Button>
      </header>

      <Tabs value={activeTab} onValueChange={(value) => updateSearch({ tab: value === 'journey' ? 'journey' : null })}>
        <TabsList className="grid h-11 w-full max-w-md grid-cols-2">
          <TabsTrigger value="current">Current Goals</TabsTrigger>
          <TabsTrigger value="journey">Past &amp; Journey</TabsTrigger>
        </TabsList>

        <TabsContent value="current" className="mt-5 space-y-4">
          <Card>
            <CardHeader className="gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <CardTitle>Goals for your selected months</CardTitle>
                <CardDescription className="mt-1">Choose the month range you want to focus on. Entries are saved to your journey.</CardDescription>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:min-w-[21rem]">
                <div className="space-y-1.5">
                  <Label htmlFor="journey-range-start" className="text-xs">Start month</Label>
                  <Input id="journey-range-start" type="month" value={startValue} onChange={(event) => setStartPeriod(event.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="journey-range-end" className="text-xs">End month</Label>
                  <Input id="journey-range-end" type="month" min={startValue} value={endValue} onChange={(event) => isMonthValue(event.target.value) && updateSearch({ end: event.target.value })} />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/50 px-4 py-3">
                <div>
                  <p className="font-medium">{format(new Date(parseMonthValue(startValue).year, parseMonthValue(startValue).month - 1, 1), 'MMM yyyy')} – {format(new Date(parseMonthValue(endValue).year, parseMonthValue(endValue).month - 1, 1), 'MMM yyyy')}</p>
                  <p className="text-xs text-muted-foreground">{currentRecords.length} {currentRecords.length === 1 ? 'entry' : 'entries'} · {completedCount} completed</p>
                </div>
                <Button onClick={() => openNewEntry(now.getFullYear(), true)}><Plus className="mr-2 h-4 w-4" />Add goal</Button>
              </div>
              {recordsQuery.isLoading ? (
                <div className="py-10 text-center text-sm text-muted-foreground">Loading your journey…</div>
              ) : recordsQuery.isError ? (
                <div className="rounded-xl bg-destructive/10 p-4 text-sm text-destructive">Could not load journey entries. Please try again.</div>
              ) : currentRecords.length ? (
                <div className="space-y-3">{currentRecords.map((record) => renderRecord(record, true))}</div>
              ) : (
                <div className="rounded-2xl border border-dashed p-8 text-center">
                  <CalendarDays className="mx-auto h-8 w-8 text-muted-foreground/60" />
                  <h3 className="mt-3 font-semibold">A fresh stretch of time</h3>
                  <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">There are no goals in this month range yet. Add a goal and break the plan into points you can follow.</p>
                  <Button className="mt-4" variant="outline" onClick={() => openNewEntry(now.getFullYear(), true)}><Plus className="mr-2 h-4 w-4" />Add your first goal</Button>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="journey" className="mt-5 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Past work &amp; future milestones</CardTitle>
              <CardDescription>Years with entries are highlighted. Add or update your point-wise history anytime.</CardDescription>
            </CardHeader>
            <CardContent>
              {recordsQuery.isLoading ? (
                <div className="py-10 text-center text-sm text-muted-foreground">Loading your journey…</div>
              ) : recordsQuery.isError ? (
                <div className="rounded-xl bg-destructive/10 p-4 text-sm text-destructive">Could not load journey entries. Please try again.</div>
              ) : (
                <div className="space-y-2">
                  {years.map((year) => {
                    const yearRecords = recordsByYear.get(year) ?? [];
                    const hasEntries = yearRecords.length > 0;
                    const isOpen = openYears.has(year);
                    return (
                      <section key={year} className={`overflow-hidden rounded-xl ring-1 ${hasEntries ? 'bg-emerald-500/[0.045] ring-emerald-500/25' : 'bg-muted/25 ring-border/50'}`}>
                        <div className="flex items-center gap-2 p-2 sm:p-3">
                          <button type="button" className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-1.5 text-left" aria-expanded={isOpen} onClick={() => hasEntries && toggleYear(year)}>
                            {hasEntries ? (isOpen ? <ChevronDown className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" /> : <ChevronRight className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />) : <span className="h-4 w-4 shrink-0" />}
                            <span className={`text-lg font-semibold ${hasEntries ? 'text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground'}`}>{year}</span>
                            <span className={`text-xs ${hasEntries ? 'text-emerald-700/80 dark:text-emerald-300/80' : 'text-muted-foreground'}`}>
                              {hasEntries ? `${yearRecords.length} ${yearRecords.length === 1 ? 'entry' : 'entries'}` : 'No entries yet'}
                            </span>
                          </button>
                          <Button variant={hasEntries ? 'outline' : 'ghost'} size="sm" className="shrink-0" onClick={() => openNewEntry(year)}>
                            <Plus className="mr-1 h-4 w-4" /><span className="hidden sm:inline">Add</span>
                          </Button>
                        </div>
                        {hasEntries && isOpen && (
                          <div className="space-y-3 border-t border-border/50 p-3 sm:p-4">
                            {yearRecords.map((record) => renderRecord(record))}
                            <Button variant="outline" size="sm" onClick={() => openNewEntry(year)}><Plus className="mr-2 h-4 w-4" />Add entry in {year}</Button>
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) setEditingRecord(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editingRecord ? 'Edit journey entry' : 'Add to your journey'}</DialogTitle>
            <DialogDescription>Save goals, work, or learnings with a date range and one point per line.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <div className="space-y-1.5">
              <Label htmlFor="journey-title">Title</Label>
              <Input id="journey-title" value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} placeholder="What are you working on or remembering?" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="journey-category">Category</Label>
              <Input id="journey-category" value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))} placeholder="Personal Milestones" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="journey-start-year">Start year</Label>
                <Input id="journey-start-year" type="number" min="1900" max="9999" value={form.startYear} onChange={(event) => setForm((current) => ({ ...current, startYear: event.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Start month <span className="font-normal text-muted-foreground">(optional)</span></Label>
                <Select value={form.startMonth || 'unspecified'} onValueChange={(value) => setForm((current) => ({ ...current, startMonth: value === 'unspecified' ? '' : value }))}>
                  <SelectTrigger><SelectValue placeholder="Choose month" /></SelectTrigger>
                  <SelectContent><SelectItem value="unspecified">Not specified</SelectItem>{monthOptions.map((month) => <SelectItem key={month.value} value={month.value}>{month.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="journey-end-year">End year <span className="font-normal text-muted-foreground">(optional)</span></Label>
                <Input id="journey-end-year" type="number" min="1900" max="9999" value={form.endYear} onChange={(event) => setForm((current) => ({ ...current, endYear: event.target.value }))} placeholder="Ongoing" />
              </div>
              <div className="space-y-1.5">
                <Label>End month <span className="font-normal text-muted-foreground">(optional)</span></Label>
                <Select value={form.endMonth || 'unspecified'} onValueChange={(value) => setForm((current) => ({ ...current, endMonth: value === 'unspecified' ? '' : value }))}>
                  <SelectTrigger><SelectValue placeholder="Choose month" /></SelectTrigger>
                  <SelectContent><SelectItem value="unspecified">Not specified</SelectItem>{monthOptions.map((month) => <SelectItem key={month.value} value={month.value}>{month.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="journey-points">Work &amp; learnings</Label>
              <Textarea id="journey-points" rows={5} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} placeholder={'One point per line, for example:\nPrepared for the exam\nCompleted a project\nLearned a new skill'} />
              <p className="text-xs text-muted-foreground">Each line is shown as a separate point in your timeline.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="journey-status">Status</Label>
              <Select value={form.status} onValueChange={(value) => setForm((current) => ({ ...current, status: value as JourneyStatus }))}>
                <SelectTrigger id="journey-status"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="planned">Planned</SelectItem>
                  <SelectItem value="ongoing">Ongoing</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending || !form.title.trim()}>
              {saveMutation.isPending ? 'Saving…' : editingRecord ? 'Save changes' : 'Save entry'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}