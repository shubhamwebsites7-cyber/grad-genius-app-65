import { getEventMessage, pickSmartMessage, type NotificationEvent, type NotificationLanguage, type SmartMessage, type NotificationCategory } from './rules';

export interface NotificationSettings {
  enable_all: boolean;
  morning: boolean;
  todo: boolean;
  pomodoro: boolean;
  motivational: boolean;
  language: NotificationLanguage;
}

export const DEFAULT_SETTINGS: NotificationSettings = {
  enable_all: true,
  morning: true,
  todo: true,
  pomodoro: true,
  motivational: true,
  language: 'english',
};

const LS_KEY = 'goalgrip.notificationSettings';

function scopedKey(key: string, userId?: string) {
  return userId ? `${key}.${userId}` : key;
}

export function loadLocalSettings(userId?: string): NotificationSettings {
  try {
    const raw = localStorage.getItem(scopedKey(LS_KEY, userId));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<NotificationSettings>;
      return {
        enable_all: typeof parsed.enable_all === 'boolean' ? parsed.enable_all : DEFAULT_SETTINGS.enable_all,
        morning: typeof parsed.morning === 'boolean' ? parsed.morning : DEFAULT_SETTINGS.morning,
        todo: typeof parsed.todo === 'boolean' ? parsed.todo : DEFAULT_SETTINGS.todo,
        pomodoro: typeof parsed.pomodoro === 'boolean' ? parsed.pomodoro : DEFAULT_SETTINGS.pomodoro,
        motivational: typeof parsed.motivational === 'boolean' ? parsed.motivational : DEFAULT_SETTINGS.motivational,
        language: parsed.language === 'hindi' ? 'hindi' : 'english',
      };
    }
  } catch {}
  return DEFAULT_SETTINGS;
}

export function saveLocalSettings(userId: string | undefined, s: NotificationSettings) {
  try {
    localStorage.setItem(scopedKey(LS_KEY, userId), JSON.stringify(s));
  } catch (error) {
    console.error('Could not save notification preferences locally.', error);
  }
}

export async function ensurePermission(): Promise<boolean> {
  if (typeof Notification === 'undefined') return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  try {
    const res = await Notification.requestPermission();
    if (res === 'granted' && typeof window !== 'undefined') {
      window.dispatchEvent(new Event('goalgrip:notifications-permission-changed'));
    }
    return res === 'granted';
  } catch (error) {
    console.error('Notification permission could not be requested.', error);
    return false;
  }
}

function isCategoryEnabled(s: NotificationSettings, cat: NotificationCategory) {
  if (!s.enable_all) return false;
  return s[cat];
}

async function show(msg: SmartMessage): Promise<boolean> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
  try {
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration) {
        const options = {
          body: msg.body,
          tag: msg.id,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          data: { url: '/dashboard/todo', category: msg.category },
          requireInteraction: true,
          actions: [{ action: 'ok', title: 'OK' }],
        } as NotificationOptions;
        await registration.showNotification(msg.title, options);
        return true;
      }
    }
  } catch (error) {
    console.warn('Service worker notification failed; trying browser notification.', error);
  }
  try {
    new Notification(msg.title, { body: msg.body, icon: '/pwa-192x192.png', tag: msg.id, requireInteraction: true });
    return true;
  } catch (error) {
    console.error('Could not display notification.', error);
    return false;
  }
}

/** Called from Pomodoro page when a focus session ends. */
export async function notifyEvent(event: NotificationEvent, userId?: string) {
  const s = loadLocalSettings(userId);
  const msg = getEventMessage(event, s.language);
  if (!isCategoryEnabled(s, msg.category)) return;
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  await show(msg);
}

export async function notifyPomodoroComplete(userId?: string) {
  await notifyEvent('pomodoro-complete', userId);
}

export interface SmartContextProvider {
  (): Promise<{
    name: string;
    todosTotal: number;
    todosCompleted: number;
    goalsPending: number;
  }>;
}

const SHOWN_KEY = 'goalgrip.notificationShown';

function localDateKey() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function hasShownToday(userId: string, id: string) {
  try {
    const raw = localStorage.getItem(scopedKey(SHOWN_KEY, userId));
    const map = raw ? JSON.parse(raw) : {};
    const today = localDateKey();
    return map[today]?.includes(id);
  } catch { return false; }
}

function markShownToday(userId: string, id: string) {
  try {
    const key = scopedKey(SHOWN_KEY, userId);
    const raw = localStorage.getItem(key);
    const map = raw ? JSON.parse(raw) : {};
    const today = localDateKey();
    map[today] = Array.from(new Set([...(map[today] || []), id]));
    // prune old keys
    Object.keys(map).filter((k) => k !== today).forEach((k) => delete map[k]);
    localStorage.setItem(key, JSON.stringify(map));
  } catch (error) {
    console.error('Could not save notification delivery state.', error);
  }
}

/** Runs reminders for one signed-in account while the app is open. */
export function startSmartReminders(getContext: SmartContextProvider, userId: string): () => void {
  let disposed = false;
  let running = false;
  const run = async () => {
    if (disposed || running) return;
    running = true;
    try {
      const s = loadLocalSettings(userId);
      if (!s.enable_all) return;
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
      const ctx = await getContext();
      const msg = pickSmartMessage({ ...ctx, hour: new Date().getHours() }, s.language);
      if (!msg) return;
      if (!isCategoryEnabled(s, msg.category)) return;
      if (hasShownToday(userId, msg.id)) return;
      if (await show(msg)) markShownToday(userId, msg.id);
    } catch (error) {
      console.error('Smart reminder check failed.', error);
    } finally {
      running = false;
    }
  };
  const initialTimeout = window.setTimeout(run, 15_000);
  const interval = window.setInterval(run, 2 * 60 * 60 * 1000);
  const runWhenVisible = () => {
    if (document.visibilityState === 'visible') void run();
  };
  window.addEventListener('focus', runWhenVisible);
  document.addEventListener('visibilitychange', runWhenVisible);
  window.addEventListener('goalgrip:notifications-permission-changed', runWhenVisible);
  return () => {
    disposed = true;
    window.clearTimeout(initialTimeout);
    window.clearInterval(interval);
    window.removeEventListener('focus', runWhenVisible);
    document.removeEventListener('visibilitychange', runWhenVisible);
    window.removeEventListener('goalgrip:notifications-permission-changed', runWhenVisible);
  };
}