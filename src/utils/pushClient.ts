import {
  NotificationChannels,
  ReminderSettings,
  Todo,
} from '../types/todo';

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray.buffer;
}

export async function subscribeToWebPush(): Promise<{
  subscription: PushSubscription | null;
  error?: string;
}> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return {
      subscription: null,
      error: 'Web Push is not supported in this browser.',
    };
  }

  const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY;
  if (!vapidPublicKey) {
    return {
      subscription: null,
      error: 'VITE_VAPID_PUBLIC_KEY is not configured in environment variables.',
    };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return { subscription: null, error: 'Notification permission denied.' };
    }

    const registration = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      });
    }
    return { subscription };
  } catch (err) {
    return {
      subscription: null,
      error: err instanceof Error ? err.message : 'Failed to subscribe.',
    };
  }
}

export async function syncWithBackend(params: {
  userId: string;
  todos: Todo[];
  categories?: string[];
  settings: ReminderSettings;
  channels: NotificationChannels;
  pushSubscription?: PushSubscription | null;
}): Promise<boolean> {
  try {
    const res = await fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: params.userId,
        timezoneOffsetMinutes: new Date().getTimezoneOffset(),
        todos: params.todos,
        categories: params.categories,
        settings: {
          previousDayTime: params.settings.previousDayTime,
          sameDayMorningTime: params.settings.sameDayMorningTime,
        },
        channels: params.channels,
        pushSubscription: params.pushSubscription
          ? params.pushSubscription.toJSON()
          : undefined,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export interface TestChannelResult {
  channel: 'email' | 'webPush';
  status: 'sent' | 'skipped' | 'error';
  detail?: string;
}

export async function sendBackendTestNotification(params: {
  channels: NotificationChannels;
  pushSubscription?: PushSubscription | null;
  task?: {
    title: string;
    dueDate?: string;
    dueTime?: string;
    category?: string;
    priority?: string;
    notes?: string;
    dailyRepeat?: boolean;
  };
}): Promise<{ ok: boolean; results: TestChannelResult[]; error?: string }> {
  try {
    const res = await fetch('/api/test-notification', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        channels: params.channels,
        pushSubscription: params.pushSubscription
          ? params.pushSubscription.toJSON()
          : undefined,
        task: params.task,
      }),
    });
    const rawText = await res.text();
    let data: { error?: string; results?: TestChannelResult[] } = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      return {
        ok: false,
        results: [],
        error: rawText || `Server returned HTTP ${res.status}`,
      };
    }
    if (!res.ok) {
      return { ok: false, results: [], error: data.error || 'Request failed' };
    }
    return { ok: true, results: data.results || [] };
  } catch (err) {
    return {
      ok: false,
      results: [],
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}
