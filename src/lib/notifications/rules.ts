export type NotificationCategory = 'morning' | 'todo' | 'pomodoro' | 'motivational';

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
export function pickSmartMessage(ctx: SmartContext): SmartMessage | null {
  const name = ctx.name || 'there';

  // Morning planning window (5–10am)
  if (ctx.hour >= 5 && ctx.hour < 10 && ctx.todosTotal === 0) {
    return {
      id: 'morning-plan',
      category: 'morning',
      title: `Good morning, ${name}`,
      body: 'Aaj kya-kya karna hai? 2-3 kaam likh le, phir aaram se shuru kar.',
    };
  }

  // Empty todo list any time of day
  if (ctx.todosTotal === 0) {
    return {
      id: 'todo-empty',
      category: 'todo',
      title: 'Aaj ka plan?',
      body: 'Aaj ke kaam abhi add nahi kiye. Jo zaroori hai, woh likh le.',
    };
  }

  // All complete
  if (ctx.todosTotal > 0 && ctx.todosCompleted === ctx.todosTotal) {
    return {
      id: 'todo-all-done',
      category: 'motivational',
      title: 'Badhiya kaam!',
      body: 'Aaj ka saara kaam nipta diya. Ab thoda aaram bhi kar le.',
    };
  }

  // None started yet
  if (ctx.todosTotal > 0 && ctx.todosCompleted === 0) {
    return {
      id: 'todo-inactive',
      category: 'todo',
      title: 'Shuruaat karte hain',
      body: 'Kaam toh likh liye, ab ek chhota sa task nipta le. Shuru karna hi main hai.',
    };
  }

  // Partial progress
  if (ctx.todosCompleted > 0 && ctx.todosCompleted < ctx.todosTotal) {
    return {
      id: 'todo-progress',
      category: 'motivational',
      title: 'Achha chal raha hai',
      body: `Aaj ke ${ctx.todosTotal} mein se ${ctx.todosCompleted} kaam ho gaye. Baaki bhi dheere-dheere kar lena.`,
    };
  }

  // Goal reminder fallback
  if (ctx.goalsPending > 0) {
    return {
      id: 'goal-reminder',
      category: 'motivational',
      title: 'Goals check',
      body: 'Aaj ke tasks ho gaye, ab apne goals ke liye bhi thoda time nikaal lena.',
    };
  }

  return null;
}

export const POMODORO_COMPLETE_MESSAGE: SmartMessage = {
  id: 'pomodoro-complete',
  category: 'pomodoro',
  title: 'Break time',
  body: 'Timer khatam ho gaya. Thoda paani pee le, phir mann ho toh agla session shuru kar.',
};