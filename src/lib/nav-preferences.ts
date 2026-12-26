export type NavPageId = 'todo' | 'habits' | 'pomodoro' | 'leaderboard' | 'goals' | 'notes' | 'settings';

export type NavPageMeta = {
  id: NavPageId;
  label: string;
  url: string;
  locked?: boolean;
};

export const ALL_NAV_PAGES: NavPageMeta[] = [
  { id: 'todo', label: 'Todo', url: '/dashboard/todo' },
  { id: 'habits', label: 'Habits', url: '/dashboard/habits' },
  { id: 'pomodoro', label: 'Pomodoro', url: '/dashboard/pomodoro' },
  { id: 'leaderboard', label: 'Leaderboard', url: '/dashboard/leaderboard' },
  { id: 'goals', label: 'Goals', url: '/dashboard/goals' },
  { id: 'notes', label: 'Sticky Notes', url: '/dashboard/notes' },
  { id: 'settings', label: 'Settings', url: '/dashboard/settings', locked: true },
];

export const DEFAULT_VISIBLE_PAGES: NavPageId[] = [
  'todo',
  'habits',
  'pomodoro',
  'leaderboard',
  'goals',
  'settings',
];

const EVENT_NAME = 'directionless-nav-pages-changed';
const storageKey = (userId?: string | null) => `directionless_visible_pages_${userId || 'guest'}`;

export function getVisiblePages(userId?: string | null): NavPageId[] {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) return DEFAULT_VISIBLE_PAGES;

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_VISIBLE_PAGES;

    const valid = new Set(ALL_NAV_PAGES.map((page) => page.id));
    const filtered = Array.from(new Set(parsed.filter((id): id is NavPageId => typeof id === 'string' && valid.has(id as NavPageId))));
    return filtered.includes('settings') ? filtered : [...filtered, 'settings'];
  } catch {
    return DEFAULT_VISIBLE_PAGES;
  }
}

export function setVisiblePages(userId: string | null | undefined, pages: NavPageId[]) {
  const valid = new Set(ALL_NAV_PAGES.map((page) => page.id));
  const filtered = Array.from(new Set(pages.filter((id) => valid.has(id))));
  const next = filtered.includes('settings') ? filtered : [...filtered, 'settings'];

  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(next));
  } finally {
    window.dispatchEvent(new Event(EVENT_NAME));
  }
}

export function subscribeVisiblePages(callback: () => void) {
  window.addEventListener(EVENT_NAME, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(EVENT_NAME, callback);
    window.removeEventListener('storage', callback);
  };
}