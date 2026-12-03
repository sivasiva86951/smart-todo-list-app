import {
  NotificationChannels,
  ReminderSettings,
  Todo,
  TriggeredReminder,
} from '../types/todo';
import { getTodayISO, getTomorrowISO } from './dateUtils';

const TODOS_KEY = 'remindly_todos_v1';
const SETTINGS_KEY = 'remindly_settings_v1';
const TRIGGERED_KEY = 'remindly_triggered_v1';
const THEME_KEY = 'remindly_theme_v1';
const CHANNELS_KEY = 'remindly_channels_v1';
const USER_ID_KEY = 'remindly_user_id_v1';
const CATEGORIES_KEY = 'remindly_categories_v1';
const SESSION_KEY = 'remindly_session_v1';

export interface AuthSession {
  token: string;
  email: string;
  name: string;
  picture?: string;
  provider: 'email' | 'google';
  expiresAt: number;
}

export function loadSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed.token || Date.now() >= parsed.expiresAt) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveSession(session: AuthSession): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_KEY);
}

export const DEFAULT_CATEGORIES: string[] = [
  'Work',
  'Personal',
  'Health',
  'Errands',
  'Other',
];

export const DEFAULT_CHANNELS: NotificationChannels = {
  emailEnabled: false,
  emailAddress: '',
  webPushEnabled: false,
  autoHighlightGoogleCalendar: true,
};

export const DEFAULT_SETTINGS: ReminderSettings = {
  browserNotificationsEnabled: false,
  soundEnabled: true,
  previousDayTime: '18:00',
  sameDayMorningTime: '08:30',
};

function getInitialSampleTodos(): Todo[] {
  const today = getTodayISO();
  const tomorrow = getTomorrowISO();
  const nowIso = new Date().toISOString();

  return [
    {
      id: 'sample-1',
      title: 'Review project roadmap & sprint goals',
      notes: 'Prepare key milestones before the morning standup.',
      dueDate: today,
      dueTime: '10:30',
      priority: 'high',
      category: 'Work',
      reminderTiming: 'same_day_before_9am',
      completed: false,
      createdAt: nowIso,
    },
    {
      id: 'sample-2',
      title: 'Submit monthly expense report',
      notes: 'Attach all travel and software receipts.',
      dueDate: tomorrow,
      dueTime: '15:00',
      priority: 'medium',
      category: 'Work',
      reminderTiming: 'both',
      completed: false,
      createdAt: nowIso,
    },
    {
      id: 'sample-3',
      title: 'Evening 30-min run & stretch',
      dueDate: today,
      dueTime: '18:30',
      priority: 'low',
      category: 'Health',
      reminderTiming: 'previous_day',
      completed: false,
      createdAt: nowIso,
    },
  ];
}

export function pruneExpiredTodos(todos: Todo[]): Todo[] {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 7);
  const y = cutoff.getFullYear();
  const m = String(cutoff.getMonth() + 1).padStart(2, '0');
  const d = String(cutoff.getDate()).padStart(2, '0');
  const cutoffISO = `${y}-${m}-${d}`;

  return todos.filter((t) => {
    if (t.dailyRepeat) return true;
    if (!t.dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(t.dueDate)) return true;
    return t.dueDate >= cutoffISO;
  });
}

export function loadTodos(): Todo[] {
  try {
    const raw = localStorage.getItem(TODOS_KEY);
    if (!raw) {
      const samples = getInitialSampleTodos();
      saveTodos(samples);
      return samples;
    }
    const parsed = JSON.parse(raw) as Todo[];
    const pruned = pruneExpiredTodos(parsed);
    if (pruned.length !== parsed.length) {
      localStorage.setItem(TODOS_KEY, JSON.stringify(pruned));
    }
    return pruned;
  } catch {
    return [];
  }
}

export function saveTodos(todos: Todo[]): void {
  localStorage.setItem(TODOS_KEY, JSON.stringify(pruneExpiredTodos(todos)));
}

export function loadSettings(): ReminderSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: ReminderSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadTriggeredReminders(): TriggeredReminder[] {
  try {
    const raw = localStorage.getItem(TRIGGERED_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as TriggeredReminder[];
  } catch {
    return [];
  }
}

export function saveTriggeredReminders(items: TriggeredReminder[]): void {
  localStorage.setItem(TRIGGERED_KEY, JSON.stringify(items));
}

export function loadTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  } catch {
    return 'light';
  }
}

export function saveTheme(theme: 'light' | 'dark'): void {
  localStorage.setItem(THEME_KEY, theme);
}

export function loadChannels(): NotificationChannels {
  try {
    const raw = localStorage.getItem(CHANNELS_KEY);
    if (!raw) return DEFAULT_CHANNELS;
    return { ...DEFAULT_CHANNELS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_CHANNELS;
  }
}

export function saveChannels(channels: NotificationChannels): void {
  localStorage.setItem(CHANNELS_KEY, JSON.stringify(channels));
}

export function getOrCreateUserId(): string {
  try {
    const existing = localStorage.getItem(USER_ID_KEY);
    if (existing) return existing;
    const id =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `user_${Date.now()}`;
    localStorage.setItem(USER_ID_KEY, id);
    return id;
  } catch {
    return 'default_user';
  }
}

export function saveUserId(userId: string): void {
  localStorage.setItem(USER_ID_KEY, userId);
}

export function loadCategories(): string[] {
  try {
    const raw = localStorage.getItem(CATEGORIES_KEY);
    if (!raw) return DEFAULT_CATEGORIES;
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : DEFAULT_CATEGORIES;
  } catch {
    return DEFAULT_CATEGORIES;
  }
}

export function saveCategories(categories: string[]): void {
  localStorage.setItem(CATEGORIES_KEY, JSON.stringify(categories));
}
