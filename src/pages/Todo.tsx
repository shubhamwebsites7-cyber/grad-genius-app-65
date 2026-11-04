import { useState, useEffect } from 'react';
import { format, subDays, subMonths, startOfWeek, endOfWeek, eachDayOfInterval, eachWeekOfInterval, addDays } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Check, ChevronDown, Pencil, ArrowRight, Trash2, CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { ChartContainer } from '@/components/ui/chart-simple';
import { LineChart, Line, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } from 'recharts';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useUserPlan, isPriorityLocked } from '@/hooks/useUserPlan';
import { toast } from '@/hooks/use-toast';
import { notifyEvent } from '@/lib/notifications/scheduler';

interface Task {
  id: string;
  title: string;
  priority: 'high' | 'medium' | 'low';
  completed: boolean;
  date: string;
}

interface TaskCounts {
  high: number;
  medium: number;
  low: number;
}

const PRIORITY_LIMITS = {
  high: 3,
  medium: 3,
  low: 4
};

export default function Todo() {
  const { user } = useAuth();
  const { isPro } = useUserPlan();
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [tasks, setTasks] = useState<Task[]>([]);
  const [newTask, setNewTask] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<'high' | 'medium' | 'low'>('high');
  const [loading, setLoading] = useState(false);
  const [progressData, setProgressData] = useState<any[]>([]);
  const [period, setPeriod] = useState<'week' | 'month' | '3months'>('week');
  const [periodOffset, setPeriodOffset] = useState(0);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [openActionsId, setOpenActionsId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const taskCounts: TaskCounts = tasks.reduce(
    (acc, task) => {
      acc[task.priority]++;
      return acc;
    },
    { high: 0, medium: 0, low: 0 } as TaskCounts
  );

  const totalTasks = tasks.length;
  const completedTasks = tasks.filter(task => task.completed).length;

  // Build a 10-cell progress bar ordered high → medium → low
  const orderedTasks = (['high', 'medium', 'low'] as const).flatMap((p) =>
    tasks.filter((t) => t.priority === p)
  );
  const progressPct = Math.min(100, (completedTasks / 10) * 100);
  const [calendarOpen, setCalendarOpen] = useState(false);

  useEffect(() => {
    if (user) {
      fetchTasks();
      fetchProgressData();
    }
  }, [selectedDate, user]);

  const fetchTasks = async () => {
    if (!user) return;

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('tasks')
        .select('*')
        .eq('user_id', user.id)
        .eq('date', format(selectedDate, 'yyyy-MM-dd'))
        .order('created_at', { ascending: true });

      if (error) throw error;

      setTasks((data || []) as Task[]);
    } catch (error) {
      console.error('Error fetching tasks:', error);
      toast({
        title: "Error",
        description: "Failed to fetch tasks",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchProgressData = async () => {
    if (!user) return;

    try {
      const daysCount = period === 'week' ? 7 : period === 'month' ? 30 : 90;
      const today = subDays(new Date(), periodOffset * daysCount);
      const startDate = subDays(today, daysCount - 1);
      const mode: 'day' | 'week' = 'day';

      const { data, error } = await supabase
        .from('tasks')
        .select('date, completed')
        .eq('user_id', user.id)
        .gte('date', format(startDate, 'yyyy-MM-dd'))
        .lte('date', format(today, 'yyyy-MM-dd'));

      if (error) throw error;

      const processedData = processProgressData(data || [], startDate, today, mode);
      setProgressData(processedData);
    } catch (error) {
      console.error('Error fetching progress data:', error);
    }
  };

  const processProgressData = (data: any[], startDate: Date, endDate: Date, mode: 'day' | 'week') => {
    if (mode === 'day') {
      const days = eachDayOfInterval({ start: startDate, end: endDate });
      return days.map(day => {
        const dayStr = format(day, 'yyyy-MM-dd');
        const dayTasks = data.filter(task => task.date === dayStr);
        const completed = dayTasks.filter(task => task.completed).length;
        return {
          dateKey: dayStr,
          date: format(day, 'dd'),
          day: format(day, 'MMM dd'),
          completed: Math.min(completed, 10),
        };
      });
    }
    const weekStarts = eachWeekOfInterval({ start: startDate, end: endDate });
    return weekStarts.map(weekStart => {
      const weekEnd = endOfWeek(weekStart);
      const completedTotal = data.filter(t => {
        const d = new Date(t.date);
        return t.completed && d >= weekStart && d <= weekEnd;
      }).length;
      const avg = Math.min(10, +(completedTotal / 7).toFixed(1));
      return {
        date: format(weekStart, 'dd'),
        day: format(weekStart, 'MMM dd'),
        completed: avg,
      };
    });
  };

  const addTask = async () => {
    if (!newTask.trim() || !user) return;

    if (isPriorityLocked(newTaskPriority, isPro)) {
      toast({ title: 'Pro feature', description: 'Free plan me sirf High priority tasks add kar sakte hain.', variant: 'destructive' });
      return;
    }
    // Check priority limits
    if (taskCounts[newTaskPriority] >= PRIORITY_LIMITS[newTaskPriority]) {
      toast({
        title: "Limit reached",
        description: `You can only add ${PRIORITY_LIMITS[newTaskPriority]} ${newTaskPriority} priority tasks per day`,
        variant: "destructive",
      });
      return;
    }

    try {
      const { data, error } = await supabase
        .from('tasks')
        .insert([
          {
            title: newTask,
            priority: newTaskPriority,
            date: format(selectedDate, 'yyyy-MM-dd'),
            user_id: user.id,
          }
        ])
        .select()
        .single();

      if (error) throw error;

      const updatedTasks = [...tasks, data as Task];
      setTasks(updatedTasks);
      setNewTask('');
      
      // Calculate new counts after adding task
      const newCounts = updatedTasks.reduce(
        (acc, task) => {
          acc[task.priority]++;
          return acc;
        },
        { high: 0, medium: 0, low: 0 } as TaskCounts
      );
      
      // Keep same priority if still has room, otherwise find available priority
      if (newCounts[newTaskPriority] < PRIORITY_LIMITS[newTaskPriority]) {
        // Keep current priority
      } else {
        // Find next available priority
        const availablePriority = (['high', 'medium', 'low'] as const).find(
          p => newCounts[p] < PRIORITY_LIMITS[p] && !isPriorityLocked(p, isPro)
        );
        if (availablePriority) {
          setNewTaskPriority(availablePriority);
        }
      }
      
      toast({
        title: "Success",
        description: "Task added successfully",
      });
      void notifyEvent('task-added', user.id);
    } catch (error) {
      console.error('Error adding task:', error);
      toast({
        title: "Error",
        description: "Failed to add task",
        variant: "destructive",
      });
    }
  };

  const toggleTask = async (taskId: string, completed: boolean) => {
    try {
      const { error } = await supabase
        .from('tasks')
        .update({ completed })
        .eq('id', taskId);

      if (error) throw error;

      setTasks(tasks.map(task => 
        task.id === taskId ? { ...task, completed } : task
      ));

      fetchProgressData(); // Refresh progress data
      if (completed && user) void notifyEvent('task-completed', user.id);
    } catch (error) {
      console.error('Error updating task:', error);
      toast({
        title: "Error",
        description: "Failed to update task",
        variant: "destructive",
      });
    }
  };

  const deleteTask = async (taskId: string) => {
    try {
      const { error } = await supabase
        .from('tasks')
        .delete()
        .eq('id', taskId);

      if (error) throw error;

      setTasks(tasks.filter(task => task.id !== taskId));
      
      toast({
        title: "Success",
        description: "Task deleted successfully",
      });
    } catch (error) {
      console.error('Error deleting task:', error);
      toast({
        title: "Error",
        description: "Failed to delete task",
        variant: "destructive",
      });
    }
  };

  const copyTaskToNextDay = async (task: Task) => {
    if (!user) return;
    const nextDateObj = addDays(new Date(task.date), 1);
    const nextDate = format(nextDateObj, 'yyyy-MM-dd');
    try {
      const { data: existing, error: checkError } = await supabase
        .from('tasks')
        .select('id')
        .eq('user_id', user.id)
        .eq('date', nextDate)
        .eq('title', task.title)
        .eq('priority', task.priority)
        .maybeSingle();

      if (checkError) throw checkError;
      if (existing) {
        toast({
          title: "Already exists",
          description: `"${task.title}" is already on ${format(nextDateObj, 'MMM dd')}`,
        });
        return;
      }

      const { error } = await supabase.from('tasks').insert([
        {
          title: task.title,
          priority: task.priority,
          date: nextDate,
          user_id: user.id,
        },
      ]);
      if (error) throw error;

      toast({
        title: "Copied to next day",
        description: `"${task.title}" added to ${format(nextDateObj, 'MMM dd')}`,
      });
    } catch (error) {
      console.error('Error copying task:', error);
      toast({
        title: "Error",
        description: "Failed to copy task to next day",
        variant: "destructive",
      });
    }
  };

  useEffect(() => {
    fetchProgressData();
  }, [period, periodOffset]);

  const startEditTask = (task: Task) => {
    setEditingTaskId(task.id);
    setEditingTitle(task.title);
  };

  const saveTaskTitle = async () => {
    if (!editingTaskId || !editingTitle.trim()) {
      setEditingTaskId(null);
      return;
    }
    try {
      const { error } = await supabase
        .from('tasks')
        .update({ title: editingTitle.trim() })
        .eq('id', editingTaskId);
      if (error) throw error;
      setTasks(tasks.map(t => (t.id === editingTaskId ? { ...t, title: editingTitle.trim() } : t)));
      setEditingTaskId(null);
    } catch (error) {
      console.error('Error updating task:', error);
      toast({ title: 'Error', description: 'Failed to update task', variant: 'destructive' });
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'text-red-600';
      case 'medium': return 'text-amber-700 dark:text-amber-400';
      case 'low': return 'text-green-600';
      default: return 'text-gray-600';
    }
  };

  const getPriorityEmoji = (priority: string) => {
    switch (priority) {
      case 'high': return '🔴';
      case 'medium': return '🟡';
      case 'low': return '🟢';
      default: return '⚪';
    }
  };

  return (
    <div className="min-h-screen bg-background p-2 sm:p-4 max-w-6xl mx-auto pb-20">
      {/* Header — single row on all sizes */}
      <div className="flex items-center justify-between gap-2 mb-4 sm:mb-6">
        <h1 className="text-lg sm:text-2xl font-bold whitespace-nowrap">My ToDo</h1>
        <div className="inline-flex items-center gap-0.5 rounded-md bg-muted px-1 py-0.5 text-xs sm:text-sm">
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 sm:h-7 sm:w-7"
            onClick={() => setSelectedDate(addDays(selectedDate, -1))}
            aria-label="Previous day"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="px-1 sm:px-2 text-center tabular-nums text-foreground whitespace-nowrap">
            {format(selectedDate, 'MMM do, yyyy')}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 sm:h-7 sm:w-7"
            onClick={() => setSelectedDate(addDays(selectedDate, 1))}
            aria-label="Next day"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
          <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="icon" className="h-6 w-6 sm:h-7 sm:w-7" aria-label="Open calendar">
                <CalendarIcon className="h-3.5 w-3.5" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="center" sideOffset={6} className="w-auto p-0 animate-in fade-in-0 zoom-in-95">
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={(date) => {
                  if (date) {
                    setSelectedDate(date);
                    setCalendarOpen(false);
                  }
                }}
                className="p-3 pointer-events-auto"
              />
            </PopoverContent>
          </Popover>
        </div>
        <Button onClick={() => setShowAddForm((v) => !v)} size="sm" className="gap-1 shrink-0">
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">Add New Task</span>
          <span className="sm:hidden">Add</span>
          <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${showAddForm ? 'rotate-180' : ''}`} />
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* Add New Task - collapsible */}
        <Card className={`lg:col-span-2 overflow-hidden transition-all duration-300 ${showAddForm ? 'opacity-100 max-h-[600px]' : 'opacity-0 max-h-0 border-0 mb-0'}`}>
          <CardHeader className="pb-3 sm:pb-6">
            <CardTitle className="flex items-center gap-2 text-lg sm:text-xl">
              <Plus className="h-4 w-4 sm:h-5 sm:w-5" />
              Add New Todo
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 sm:space-y-4">
            <div>
              <label className="text-sm font-medium mb-2 block">What needs to be done?</label>
              <Input
                placeholder="Enter your task..."
                value={newTask}
                onChange={(e) => setNewTask(e.target.value)}
                className="mb-3 sm:mb-4"
              />
            </div>
            
            <div>
              <label className="text-sm font-medium mb-2 block">Priority Level</label>
              <Select value={newTaskPriority} onValueChange={(value) => setNewTaskPriority(value as 'high' | 'medium' | 'low')}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low" disabled={!isPro}>🟢 Low Priority ({taskCounts.low}/{PRIORITY_LIMITS.low}) {!isPro && '🔒'}</SelectItem>
                  <SelectItem value="medium" disabled={!isPro}>🟡 Medium Priority ({taskCounts.medium}/{PRIORITY_LIMITS.medium}) {!isPro && '🔒'}</SelectItem>
                  <SelectItem value="high">🔴 High Priority ({taskCounts.high}/{PRIORITY_LIMITS.high})</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Button onClick={addTask} className="w-full" disabled={!newTask.trim()}>
              Add Todo
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Progress Overview - smooth filling bar with wave */}
      <Card className="mb-4 sm:mb-6 mt-4 sm:mt-6">
        <CardContent className="pt-4 sm:pt-6">
          <div className="mb-3 text-sm sm:text-base font-medium">
            {Math.min(completedTasks, 10)}/10 tasks &middot; {Math.round(progressPct)}% completed
          </div>
          <div className="relative w-full h-3 rounded-full bg-muted overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-green-500 rounded-full transition-all duration-700 ease-out overflow-hidden"
              style={{ width: `${progressPct}%` }}
            >
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent animate-[wave_1.6s_linear_infinite]" />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tasks by Priority */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3 mt-4 sm:mt-6">
        {(['high', 'medium', 'low'] as const).map((priority) => (
          <Card key={priority} className="h-fit">
            <CardHeader className="pb-2 px-3 pt-3 space-y-0">
              <CardTitle className={`text-sm ${getPriorityColor(priority)} capitalize flex items-center justify-between gap-2`}>
                <span className="flex items-center gap-1.5 truncate">
                  {getPriorityEmoji(priority)} {priority} Priority
                </span>
                <span className="text-xs font-normal text-muted-foreground bg-muted px-2 py-0.5 rounded tabular-nums shrink-0">
                  {taskCounts[priority]}/{PRIORITY_LIMITS[priority]}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="relative space-y-1.5 px-2 pb-3">
              {isPriorityLocked(priority, isPro) && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-1 rounded-b-lg bg-background/60 backdrop-blur-sm text-center">
                  <span className="text-sm font-medium">🔒 Pro only</span>
                  <a href="/pricing" className="text-xs text-primary underline">Upgrade to unlock</a>
                </div>
              )}
              {tasks.filter(task => task.priority === priority).length === 0 ? (
                <div className="text-center py-4">
                  <p className="text-sm text-muted-foreground">No {priority} priority tasks yet</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Add up to {PRIORITY_LIMITS[priority]} tasks
                  </p>
                </div>
              ) : (
                tasks
                  .filter(task => task.priority === priority)
                  .map((task) => {
                    const isOpen = openActionsId === task.id;
                    return (
                      <div key={task.id} className="rounded-lg border px-2 py-1.5">
                        <div className="flex items-center gap-2">
                          {editingTaskId === task.id ? (
                            <Input
                              autoFocus
                              value={editingTitle}
                              onChange={(e) => setEditingTitle(e.target.value)}
                              onBlur={saveTaskTitle}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') saveTaskTitle();
                                if (e.key === 'Escape') setEditingTaskId(null);
                              }}
                              className="flex-1 h-7 text-sm"
                            />
                          ) : (
                            <span className={`flex-1 text-sm break-words ${task.completed ? 'line-through text-muted-foreground' : ''}`}>
                              {task.title}
                            </span>
                          )}
                          <Checkbox
                            checked={task.completed}
                            onCheckedChange={(checked) => toggleTask(task.id, checked as boolean)}
                            className="ml-auto rounded-none h-4 w-4"
                          />
                          <button
                            type="button"
                            onClick={() => setOpenActionsId(isOpen ? null : task.id)}
                            className="p-1 text-muted-foreground"
                            aria-label="Toggle actions"
                          >
                            <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
                          </button>
                        </div>
                        <div
                          className={`grid transition-all duration-300 ease-out ${isOpen ? 'grid-rows-[1fr] opacity-100 mt-1.5' : 'grid-rows-[0fr] opacity-0'}`}
                        >
                          <div className="overflow-hidden">
                            <div className="flex items-center gap-2 justify-end pt-1">
                              <button
                                type="button"
                                onClick={() => startEditTask(task)}
                                className="p-1.5 rounded-md bg-secondary text-secondary-foreground hover:bg-secondary/80 transition-colors"
                                title="Edit"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => copyTaskToNextDay(task)}
                                className="p-1.5 rounded-md bg-secondary text-secondary-foreground hover:bg-secondary/80 transition-colors"
                                title="Move to next day"
                              >
                                <ArrowRight className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteTask(task.id)}
                                className="p-1.5 rounded-md bg-destructive/10 text-destructive hover:bg-destructive/20 transition-colors"
                                title="Delete"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                              {editingTaskId === task.id && (
                                <button
                                  type="button"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={saveTaskTitle}
                                  className="text-primary"
                                  title="Save"
                                >
                                  <Check className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Progress Chart */}
      <Card className="mt-4 sm:mt-6">
        <CardHeader className="pb-2 px-3 pt-3 sm:pb-4 sm:px-6 sm:pt-6">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <CardTitle className="text-lg sm:text-xl">Progress Overview</CardTitle>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setPeriodOffset((o) => o + 1)} aria-label="Previous period">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Select value={period} onValueChange={(v) => { setPeriod(v as typeof period); setPeriodOffset(0); }}>
                <SelectTrigger className="w-[120px] border-0 shadow-none bg-muted/50 focus:ring-0 focus:ring-offset-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="week">1 Week</SelectItem>
                  <SelectItem value="month" disabled={!isPro}>1 Month {!isPro && '🔒 Pro'}</SelectItem>
                  <SelectItem value="3months" disabled={!isPro}>3 Months {!isPro && '🔒 Pro'}</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="ghost" size="icon" className="h-8 w-8" disabled={periodOffset === 0} onClick={() => setPeriodOffset((o) => Math.max(0, o - 1))} aria-label="Next period">
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="px-1 pb-2 sm:px-2 sm:pb-4">
          <div className="flex">
            <div className="w-10 shrink-0 h-56 sm:h-72 select-none pointer-events-none outline-none [&_*]:outline-none">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={[{ y: 'a', v: 0 }]} margin={{ top: 10, right: 0, left: 0, bottom: 10 }}>
                  <XAxis dataKey="y" height={40} tick={false} axisLine={false} tickLine={false} />
                  <YAxis width={36} domain={[0, 10]} ticks={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]} interval={0} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
                  <Line dataKey="v" stroke="transparent" dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          <div key={`${period}-${periodOffset}`} className="flex-1 min-w-0 overflow-x-auto [&_.recharts-wrapper_*]:outline-none [&_.recharts-surface]:outline-none focus:outline-none">
            <div
              style={
                progressData.length <= 7
                  ? { width: '100%' }
                  : { minWidth: `${progressData.length * 36}px` }
              }
            >
              <div className="h-56 sm:h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={progressData} margin={{ top: 10, right: 12, left: 12, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} vertical={false} />
                    <XAxis
                      dataKey="dateKey"
                      tickFormatter={(v: string) => (v ? v.slice(8) : '')}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11 }}
                      height={40}
                      interval={0}
                    />
                    <YAxis hide domain={[0, 10]} ticks={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]} interval={0} />
                    <Tooltip
                      contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 12 }}
                      labelStyle={{ color: 'hsl(var(--foreground))' }}
                      labelFormatter={(_, p: any) => p?.[0]?.payload?.day ?? ''}
                      formatter={(v: number) => [`${v}/10`, 'Completed']}
                    />
                    <Line
                      type="monotone"
                      dataKey="completed"
                      stroke="hsl(var(--primary))"
                      strokeWidth={2}
                      dot={{ fill: 'hsl(var(--primary))', strokeWidth: 2, r: 3 }}
                      activeDot={{ r: 5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}