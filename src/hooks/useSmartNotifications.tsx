import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { loadLocalSettings, saveLocalSettings, startSmartReminders } from '@/lib/notifications/scheduler';

/** Mount once (inside Layout) to start the background reminder loop. */
export function useSmartNotifications() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;
    let disposed = false;
    let stopReminders: (() => void) | undefined;

    const startForUser = async () => {
      const { data: settingsRow, error: settingsError } = await supabase
        .from('notification_settings')
        .select('enable_all,morning,todo,pomodoro,motivational,language')
        .eq('user_id', user.id)
        .maybeSingle();

      if (disposed) return;
      let settings = loadLocalSettings(user.id);
      if (settingsError) {
        console.error('Could not load notification preferences.', settingsError);
      } else if (settingsRow) {
        settings = {
          enable_all: settingsRow.enable_all,
          morning: settingsRow.morning,
          todo: settingsRow.todo,
          pomodoro: settingsRow.pomodoro,
          motivational: settingsRow.motivational,
          language: settingsRow.language === 'hindi' ? 'hindi' : 'english',
        };
      } else {
        const { error } = await supabase.from('notification_settings').upsert(
          { user_id: user.id, ...settings },
          { onConflict: 'user_id' },
        );
        if (error) console.error('Could not create notification preferences.', error);
      }
      saveLocalSettings(user.id, settings);
      if (disposed) return;

      stopReminders = startSmartReminders(async () => {
        const localDate = new Date();
        const today = `${localDate.getFullYear()}-${String(localDate.getMonth() + 1).padStart(2, '0')}-${String(localDate.getDate()).padStart(2, '0')}`;
        const [tasksRes, goalsRes, profileRes] = await Promise.all([
          supabase.from('tasks').select('completed').eq('user_id', user.id).eq('date', today),
          supabase.from('goal').select('completed').eq('user_id', user.id),
          supabase.from('profiles').select('name').eq('user_id', user.id).maybeSingle(),
        ]);
        const queryError = tasksRes.error || goalsRes.error || profileRes.error;
        if (queryError) throw queryError;
        const tasks = tasksRes.data ?? [];
        const goals = goalsRes.data ?? [];
        return {
          name: profileRes.data?.name?.trim() || user.email?.split('@')[0] || 'there',
          todosTotal: tasks.length,
          todosCompleted: tasks.filter((task) => task.completed).length,
          goalsPending: goals.filter((goal) => !goal.completed).length,
        };
      }, user.id);
    };

    void startForUser().catch((error) => console.error('Could not start smart reminders.', error));
    return () => {
      disposed = true;
      stopReminders?.();
    };
  }, [user]);
}