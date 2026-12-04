import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ReminderSettings,
  Todo,
  TriggeredReminder,
} from '../types/todo';
import {
  formatDueDateLabel,
  formatTime12h,
  getReminderSlotsForTodo,
  getTodayISO,
} from '../utils/dateUtils';
import { playReminderChime } from '../utils/sound';
import {
  loadTriggeredReminders,
  saveTriggeredReminders,
} from '../utils/storage';

export function useReminders(
  todos: Todo[],
  settings: ReminderSettings,
  onUpdateSettings: (next: ReminderSettings) => void
) {
  const [triggered, setTriggered] = useState<TriggeredReminder[]>(() =>
    loadTriggeredReminders()
  );
  const [latestToast, setLatestToast] = useState<TriggeredReminder | null>(null);
  const [permissionState, setPermissionState] = useState<NotificationPermission>(
    () =>
      typeof Notification !== 'undefined' ? Notification.permission : 'denied'
  );

  const triggeredRef = useRef(triggered);
  triggeredRef.current = triggered;

  const showBrowserNotification = useCallback(
    (title: string, body: string, tag?: string) => {
      if (
        typeof Notification === 'undefined' ||
        Notification.permission !== 'granted'
      ) {
        return;
      }
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker
          .getRegistration('/')
          .then((reg) => {
            if (reg && 'showNotification' in reg) {
              return reg.showNotification(title, {
                body,
                tag,
                requireInteraction: true,
              });
            }
            new Notification(title, { body, tag, requireInteraction: true });
          })
          .catch(() => {
            try {
              new Notification(title, { body, tag, requireInteraction: true });
            } catch {
              // Ignore
            }
          });
        return;
      }
      try {
        new Notification(title, { body, tag, requireInteraction: true });
      } catch {
        // Ignore
      }
    },
    []
  );

  const checkReminders = useCallback(() => {
    const now = Date.now();
    const today = getTodayISO();
    const existingMap = new Map(triggeredRef.current.map((r) => [r.key, r]));
    const newlyTriggered: TriggeredReminder[] = [];

    for (const todo of todos) {
      if (todo.completed || !todo.dueDate) continue;
      // Only trigger reminders for tasks due today or in the future
      if (todo.dueDate < today) continue;

      const slots = getReminderSlotsForTodo(todo, settings);
      for (const slot of slots) {
        if (slot.triggerAt.getTime() <= now && !existingMap.has(slot.key)) {
          const item: TriggeredReminder = {
            key: slot.key,
            todoId: todo.id,
            kind: slot.kind,
            title: todo.title,
            dueDate: todo.dueDate,
            dueTime: todo.dueTime,
            scheduledAt: slot.triggerAt.toISOString(),
            priority: todo.priority,
            category: todo.category,
            dismissed: false,
          };
          newlyTriggered.push(item);
          existingMap.set(slot.key, item);
        }
      }
    }

    if (newlyTriggered.length > 0) {
      const updated = [...newlyTriggered, ...triggeredRef.current].slice(0, 50);
      setTriggered(updated);
      saveTriggeredReminders(updated);
      setLatestToast(newlyTriggered[0]);

      if (settings.soundEnabled) {
        playReminderChime();
      }

      const first = newlyTriggered[0];
      const kindLabelMap: Record<string, string> = {
        previous_day: 'Upcoming Tomorrow',
        same_day_morning: 'Morning Reminder',
        one_hour_before: '1 Hour Before',
        half_hour_before: '30 Min Before',
        ten_min_before: '10 Min Before',
        five_min_before: '5 Min Before',
        custom_minutes: 'Custom Reminder',
        exact_custom: 'Scheduled Reminder',
      };
      const kindLabel = kindLabelMap[first.kind] || 'Task Reminder';
      const timeNote = first.dueTime ? ` at ${formatTime12h(first.dueTime)}` : '';
      showBrowserNotification(
        `${kindLabel}: ${first.title}`,
        `Due ${formatDueDateLabel(first.dueDate)}${timeNote}`,
        first.key
      );
    }
  }, [todos, settings, showBrowserNotification]);

  useEffect(() => {
    checkReminders();
    const interval = window.setInterval(checkReminders, 15000);
    return () => window.clearInterval(interval);
  }, [checkReminders]);

  // Clean up triggered reminders for completed or deleted tasks
  useEffect(() => {
    const activeIds = new Set(
      todos.filter((t) => !t.completed).map((t) => t.id)
    );
    const filtered = triggeredRef.current.filter((r) => activeIds.has(r.todoId));
    if (filtered.length !== triggeredRef.current.length) {
      setTriggered(filtered);
      saveTriggeredReminders(filtered);
    }
  }, [todos]);

  const dismissReminder = useCallback((key: string) => {
    setTriggered((prev) => {
      const target = prev.find((r) => r.key === key);
      const next = prev.map((r) =>
        r.key === key || (target && r.todoId === target.todoId)
          ? { ...r, dismissed: true }
          : r
      );
      saveTriggeredReminders(next);
      return next;
    });
    setLatestToast((prev) => (prev?.key === key ? null : prev));
  }, []);

  const dismissAll = useCallback(() => {
    setTriggered((prev) => {
      const next = prev.map((r) => ({ ...r, dismissed: true }));
      saveTriggeredReminders(next);
      return next;
    });
    setLatestToast(null);
  }, []);

  const requestNotificationPermission = useCallback(async () => {
    if (typeof Notification === 'undefined') return 'denied' as NotificationPermission;
    const result = await Notification.requestPermission();
    setPermissionState(result);
    if (result === 'granted') {
      onUpdateSettings({
        ...settings,
        browserNotificationsEnabled: true,
      });
    }
    return result;
  }, [settings, onUpdateSettings]);

  const sendTestNotification = useCallback(() => {
    if (settings.soundEnabled) {
      playReminderChime();
    }
    const testItem: TriggeredReminder = {
      key: `test_${Date.now()}`,
      todoId: 'test',
      kind: 'same_day_before_9am',
      title: 'Test Reminder: Everything is working!',
      dueDate: getTodayISO(),
      dueTime: '09:00',
      scheduledAt: new Date().toISOString(),
      priority: 'high',
      category: 'Work',
      dismissed: false,
    };
    setLatestToast(testItem);

    if (
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    ) {
      showBrowserNotification(
        'SmartTodo Windows Notification',
        'Notifications are active! You will receive reminders in Windows Action Center.',
        `test_${Date.now()}`
      );
    }
  }, [settings.soundEnabled, showBrowserNotification]);

  // Deduplicate active reminders by todoId so each task appears only once
  const activeReminders = Array.from(
    triggered
      .filter((r) => !r.dismissed)
      .reduce((map, item) => {
        if (!map.has(item.todoId)) map.set(item.todoId, item);
        return map;
      }, new Map<string, TriggeredReminder>())
      .values()
  );

  return {
    activeReminders,
    allTriggeredReminders: triggered,
    latestToast,
    clearToast: () => setLatestToast(null),
    dismissReminder,
    dismissAll,
    permissionState,
    requestNotificationPermission,
    sendTestNotification,
  };
}
