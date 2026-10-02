export type NotificationCategory = 'morning' | 'todo' | 'pomodoro' | 'motivational';
export type NotificationLanguage = 'english' | 'hindi';
export type NotificationEvent = 'task-added' | 'task-completed' | 'focus-started' | 'focus-session-saved' | 'pomodoro-complete' | 'break-complete';

export interface SmartContext {
  name: string;
  todosTotal: number;
  todosCompleted: number;
  goalsPending: number;
  hour: number; // 0-23
}

export interface SmartMessage {
  id: string;
  title: string;
  body: string;
  category: NotificationCategory;
}

/** Pure rule engine — returns the most relevant message for the given context. */
export function pickSmartMessage(ctx: SmartContext, language: NotificationLanguage = 'english'): SmartMessage | null {
  const name = ctx.name || 'there';
  const hindi = language === 'hindi';

  // Morning planning window (5–10am)
  if (ctx.hour >= 5 && ctx.hour < 10 && ctx.todosTotal === 0) {
    return {
      id: 'morning-plan',
      category: 'morning',
      title: hindi ? `Good morning, ${name}` : `Good morning, ${name}`,
      body: hindi
        ? 'Aaj kya-kya karna hai? 2-3 kaam likh le, phir aaram se shuru kar.'
        : 'What is on your list today? Add 2–3 tasks, then start at your own pace.',
    };
  }

  // Empty todo list any time of day
  if (ctx.todosTotal === 0) {
    return {
      id: 'todo-empty',
      category: 'todo',
      title: hindi ? 'Aaj ka plan?' : "Today's plan?",
      body: hindi
        ? 'Aaj ke kaam abhi add nahi kiye. Jo zaroori hai, woh likh le.'
        : "You haven't added today's tasks yet. Add what matters most.",
    };
  }

  // All complete
  if (ctx.todosTotal > 0 && ctx.todosCompleted === ctx.todosTotal) {
    return {
      id: 'todo-all-done',
      category: 'motivational',
      title: hindi ? `Badhiya kaam, ${name}!` : `All done, ${name}!`,
      body: hindi
        ? 'Aaj ka saara kaam nipta diya. Ab thoda aaram bhi kar le.'
        : "You've finished everything for today. Take some time to rest.",
    };
  }

  // None started yet
  if (ctx.todosTotal > 0 && ctx.todosCompleted === 0) {
    return {
      id: 'todo-inactive',
      category: 'todo',
      title: hindi ? 'Shuruaat karte hain' : 'Start with one',
      body: hindi
        ? 'Kaam toh likh liye, ab ek chhota sa task nipta le. Shuru karna hi main hai.'
        : `You have ${ctx.todosTotal} ${ctx.todosTotal === 1 ? 'task' : 'tasks'} planned. Start with one small task.`,
    };
  }

  // Partial progress
  if (ctx.todosCompleted > 0 && ctx.todosCompleted < ctx.todosTotal) {
    return {
      id: 'todo-progress',
      category: 'motivational',
      title: hindi ? 'Achha chal raha hai' : 'Good progress',
      body: hindi
        ? `Aaj ke ${ctx.todosTotal} mein se ${ctx.todosCompleted} kaam ho gaye. Baaki bhi dheere-dheere kar lena.`
        : `You have completed ${ctx.todosCompleted} of ${ctx.todosTotal} tasks today. Take the rest one at a time.`,
    };
  }

  // Goal reminder fallback
  if (ctx.goalsPending > 0) {
    return {
      id: 'goal-reminder',
      category: 'motivational',
      title: hindi ? 'Goals check' : 'Goals check',
      body: hindi
        ? 'Aaj ke tasks ho gaye, ab apne goals ke liye bhi thoda time nikaal lena.'
        : "Today's tasks are done. You can also make a little time for your goals.",
    };
  }

  return null;
}

export function getEventMessage(event: NotificationEvent, language: NotificationLanguage): SmartMessage {
  const hindi = language === 'hindi';
  const messages: Record<NotificationEvent, SmartMessage> = {
    'task-added': {
      id: 'task-added', category: 'todo',
      title: hindi ? 'Task add ho gaya' : 'Task added',
      body: hindi ? 'Aaj ka plan update ho gaya. Jab ready ho, shuru kar lena.' : 'Your plan is updated. Start whenever you are ready.',
    },
    'task-completed': {
      id: 'task-completed', category: 'motivational',
      title: hindi ? 'Ek task complete' : 'Task completed',
      body: hindi ? 'Ek task aur nipat gaya. Ab agla dekh le.' : 'Another task is done. Move to the next one when you are ready.',
    },
    'focus-started': {
      id: 'focus-started', category: 'pomodoro',
      title: hindi ? 'Focus shuru' : 'Focus started',
      body: hindi ? 'Timer chal raha hai. Bas isi task par dhyaan de.' : 'The timer is running. Give this task your attention.',
    },
    'focus-session-saved': {
      id: 'focus-session-saved', category: 'pomodoro',
      title: hindi ? 'Focus time save ho gaya' : 'Focus time saved',
      body: hindi ? 'Aaj ka focus time timeline mein add ho gaya.' : 'Your focus time has been added to today’s timeline.',
    },
    'pomodoro-complete': {
      id: 'pomodoro-complete', category: 'pomodoro',
      title: hindi ? 'Break ka time' : 'Break time',
      body: hindi ? 'Timer khatam ho gaya. Thoda paani pee le, phir mann ho toh agla session shuru kar.' : 'The timer is done. Have some water, then start another session when you feel ready.',
    },
    'break-complete': {
      id: 'break-complete', category: 'pomodoro',
      title: hindi ? 'Break khatam' : 'Break complete',
      body: hindi ? 'Break ho gaya. Ready ho toh agla focus session shuru kar.' : 'Your break is over. Start the next focus session when you are ready.',
    },
  };
  return messages[event];
}