import { Todo } from '../types/todo';
import { getGoogleCalendarUrl, getTodayISO, parseLocalDateTime } from './dateUtils';

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: { access_token?: string; error?: string }) => void;
          }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
        };
      };
    };
  }
}

let cachedAccessToken: string | null = null;
let tokenExpiresAt = 0;

function loadGsiScript(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.getElementById('google-gsi-script');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      return;
    }
    const script = document.createElement('script');
    script.id = 'google-gsi-script';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Google Sign-In'));
    document.head.appendChild(script);
  });
}

export function hasGoogleClientId(): boolean {
  return Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);
}

export function isGoogleCalendarConnected(): boolean {
  return Boolean(cachedAccessToken && Date.now() < tokenExpiresAt);
}

export async function connectGoogleCalendar(): Promise<{
  ok: boolean;
  error?: string;
}> {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  if (!clientId) {
    return {
      ok: false,
      error:
        'VITE_GOOGLE_CLIENT_ID is not set. Using 1-click Google Calendar link instead.',
    };
  }

  try {
    await loadGsiScript();
    return await new Promise((resolve) => {
      const client = window.google!.accounts!.oauth2!.initTokenClient({
        client_id: clientId,
        scope: 'https://www.googleapis.com/auth/calendar.events',
        callback: (resp) => {
          if (resp.access_token) {
            cachedAccessToken = resp.access_token;
            tokenExpiresAt = Date.now() + 50 * 60 * 1000;
            resolve({ ok: true });
          } else {
            resolve({ ok: false, error: resp.error || 'Authorization cancelled' });
          }
        },
      });
      client.requestAccessToken({ prompt: 'consent' });
    });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Google Calendar auth failed',
    };
  }
}

/**
 * Creates a color-highlighted event on the user's primary Google Calendar
 * if connected via OAuth2; otherwise returns the 1-click Google Calendar URL.
 */
export async function highlightTaskInGoogleCalendar(todo: Todo): Promise<{
  syncedViaApi: boolean;
  calendarUrl: string;
}> {
  const calendarUrl = getGoogleCalendarUrl(todo);
  if (!isGoogleCalendarConnected() || !cachedAccessToken) {
    return { syncedViaApi: false, calendarUrl };
  }

  const dateStr = todo.dueDate || getTodayISO();
  const colorId =
    todo.priority === 'high' ? '11' : todo.priority === 'medium' ? '6' : '2';

  const overrides: { method: 'popup'; minutes: number }[] = [];
  if (todo.customReminder?.oneHourBefore) {
    overrides.push({ method: 'popup', minutes: 60 });
  }
  if (todo.customReminder?.halfHourBefore) {
    overrides.push({ method: 'popup', minutes: 30 });
  }
  if (overrides.length === 0) {
    overrides.push({ method: 'popup', minutes: 30 });
  }

  const eventBody: Record<string, unknown> = {
    summary: `★ ${todo.title}`,
    description: todo.notes || `SmartTodo (${todo.category})`,
    colorId,
    reminders: {
      useDefault: false,
      overrides,
    },
  };

  if (todo.dueTime) {
    const start = parseLocalDateTime(dateStr, todo.dueTime);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    eventBody.start = { dateTime: start.toISOString() };
    eventBody.end = { dateTime: end.toISOString() };
  } else {
    eventBody.start = { date: dateStr };
    eventBody.end = { date: dateStr };
  }

  if (todo.dailyRepeat) {
    eventBody.recurrence = ['RRULE:FREQ=DAILY'];
  }

  try {
    const res = await fetch(
      'https://www.googleapis.com/calendar/v3/calendars/primary/events',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cachedAccessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(eventBody),
      }
    );
    if (res.ok) {
      return { syncedViaApi: true, calendarUrl };
    }
  } catch {
    // Fall back to template URL
  }

  return { syncedViaApi: false, calendarUrl };
}
