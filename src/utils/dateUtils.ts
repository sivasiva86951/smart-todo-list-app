import { ReminderSettings, Todo } from '../types/todo';

export function getTodayISO(): string {
  return toLocalISODate(new Date());
}

export function getTomorrowISO(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return toLocalISODate(d);
}

export function toLocalISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDateTime(dateStr: string, timeStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm, 0, 0);
}

export function formatTime12h(time24: string): string {
  if (!time24) return '';
  const [hhStr, mmStr] = time24.split(':');
  const hh = Number(hhStr);
  const mm = Number(mmStr);
  const period = hh >= 12 ? 'PM' : 'AM';
  const hour12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${hour12}:${String(mm).padStart(2, '0')} ${period}`;
}

export function formatDueDateLabel(dateStr: string): string {
  if (!dateStr) return 'No date';
  const today = getTodayISO();
  const tomorrow = getTomorrowISO();
  if (dateStr === today) return 'Today';
  if (dateStr === tomorrow) return 'Tomorrow';

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (dateStr === toLocalISODate(yesterday)) return 'Yesterday';

  const [y, m, d] = dateStr.split('-').map(Number);
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function isOverdue(todo: Todo): boolean {
  if (todo.completed || !todo.dueDate) return false;
  const today = getTodayISO();
  if (todo.dueDate < today) return true;
  if (todo.dueDate === today && todo.dueTime) {
    const due = parseLocalDateTime(todo.dueDate, todo.dueTime);
    return due.getTime() < Date.now();
  }
  return false;
}

export interface ComputedReminderSlot {
  key: string;
  kind: 'previous_day' | 'same_day_before_9am' | 'custom_exact';
  triggerAt: Date;
  label: string;
}

function formatOffsetDate(d: Date): string {
  return formatTime12h(
    `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  );
}

/**
 * Computes all exact Date timestamps when a task's reminders should fire,
 * supporting daily recurrence, 1h/30m before due time, previous day, and custom times.
 */
export function getReminderSlotsForTodo(
  todo: Todo,
  settings: ReminderSettings
): ComputedReminderSlot[] {
  if (todo.completed || todo.reminderTiming === 'none') {
    return [];
  }

  const effectiveDate = todo.dailyRepeat ? getTodayISO() : todo.dueDate;
  if (!effectiveDate) return [];

  const slots: ComputedReminderSlot[] = [];
  const [y, m, d] = effectiveDate.split('-').map(Number);
  const custom = todo.customReminder;

  if (custom) {
    if (custom.oneHourBefore && todo.dueTime) {
      const due = parseLocalDateTime(effectiveDate, todo.dueTime);
      const triggerAt = new Date(due.getTime() - 60 * 60 * 1000);
      slots.push({
        key: `${todo.id}_1h_${effectiveDate}_${todo.dueTime}`,
        kind: 'custom_exact',
        triggerAt,
        label: `1 hr before · ${formatOffsetDate(triggerAt)}`,
      });
    }

    if (custom.halfHourBefore && todo.dueTime) {
      const due = parseLocalDateTime(effectiveDate, todo.dueTime);
      const triggerAt = new Date(due.getTime() - 30 * 60 * 1000);
      slots.push({
        key: `${todo.id}_30m_${effectiveDate}_${todo.dueTime}`,
        kind: 'custom_exact',
        triggerAt,
        label: `30 min before · ${formatOffsetDate(triggerAt)}`,
      });
    }

    if (custom.tenMinBefore && todo.dueTime) {
      const due = parseLocalDateTime(effectiveDate, todo.dueTime);
      const triggerAt = new Date(due.getTime() - 10 * 60 * 1000);
      slots.push({
        key: `${todo.id}_10m_${effectiveDate}_${todo.dueTime}`,
        kind: 'custom_exact',
        triggerAt,
        label: `10 min before · ${formatOffsetDate(triggerAt)}`,
      });
    }

    if (custom.fiveMinBefore && todo.dueTime) {
      const due = parseLocalDateTime(effectiveDate, todo.dueTime);
      const triggerAt = new Date(due.getTime() - 5 * 60 * 1000);
      slots.push({
        key: `${todo.id}_5m_${effectiveDate}_${todo.dueTime}`,
        kind: 'custom_exact',
        triggerAt,
        label: `5 min before · ${formatOffsetDate(triggerAt)}`,
      });
    }

    if (
      custom.customMinutesBefore &&
      custom.customMinutesBefore > 0 &&
      todo.dueTime
    ) {
      const due = parseLocalDateTime(effectiveDate, todo.dueTime);
      const triggerAt = new Date(
        due.getTime() - custom.customMinutesBefore * 60 * 1000
      );
      slots.push({
        key: `${todo.id}_cm${custom.customMinutesBefore}_${effectiveDate}_${todo.dueTime}`,
        kind: 'custom_exact',
        triggerAt,
        label: `${custom.customMinutesBefore} min before · ${formatOffsetDate(triggerAt)}`,
      });
    }

    if (custom.previousDayEnabled) {
      const prevDate = new Date(y, m - 1, d - 1);
      const prevISO = toLocalISODate(prevDate);
      const time = custom.previousDayTime || settings.previousDayTime;
      const triggerAt = parseLocalDateTime(prevISO, time);
      slots.push({
        key: `${todo.id}_previous_day_${effectiveDate}_${time}`,
        kind: 'previous_day',
        triggerAt,
        label: `Day before · ${formatTime12h(time)}`,
      });
    }

    if (custom.sameDayEnabled) {
      const time = custom.sameDayTime || settings.sameDayMorningTime;
      const triggerAt = parseLocalDateTime(effectiveDate, time);
      slots.push({
        key: `${todo.id}_same_day_${effectiveDate}_${time}`,
        kind: 'same_day_before_9am',
        triggerAt,
        label: `${todo.dailyRepeat ? 'Daily' : 'Same day'} · ${formatTime12h(time)}`,
      });
    }

    if (custom.exactEnabled && custom.exactDate && custom.exactTime) {
      const triggerAt = parseLocalDateTime(custom.exactDate, custom.exactTime);
      slots.push({
        key: `${todo.id}_exact_${custom.exactDate}_${custom.exactTime}`,
        kind: 'custom_exact',
        triggerAt,
        label: `${formatDueDateLabel(custom.exactDate)} · ${formatTime12h(custom.exactTime)}`,
      });
    }

    return slots;
  }

  // Fallback for legacy / quick-added tasks without customReminder object
  if (todo.reminderTiming === 'previous_day' || todo.reminderTiming === 'both') {
    const prevDate = new Date(y, m - 1, d - 1);
    const prevISO = toLocalISODate(prevDate);
    const triggerAt = parseLocalDateTime(prevISO, settings.previousDayTime);
    slots.push({
      key: `${todo.id}_previous_day_${effectiveDate}_${settings.previousDayTime}`,
      kind: 'previous_day',
      triggerAt,
      label: `Day before · ${formatTime12h(settings.previousDayTime)}`,
    });
  }

  if (
    todo.reminderTiming === 'same_day_before_9am' ||
    todo.reminderTiming === 'both'
  ) {
    const triggerAt = parseLocalDateTime(
      effectiveDate,
      settings.sameDayMorningTime
    );
    slots.push({
      key: `${todo.id}_same_day_${effectiveDate}_${settings.sameDayMorningTime}`,
      kind: 'same_day_before_9am',
      triggerAt,
      label: `${todo.dailyRepeat ? 'Daily' : 'Same day'} · ${formatTime12h(settings.sameDayMorningTime)}`,
    });
  }

  return slots;
}

export function getGoogleCalendarUrl(todo: Todo): string {
  const dateStr = (todo.dueDate || getTodayISO()).replace(/-/g, '');
  let datesParam = `${dateStr}/${dateStr}`;
  if (todo.dueTime) {
    const start = parseLocalDateTime(todo.dueDate || getTodayISO(), todo.dueTime);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const fmt = (dt: Date) =>
      `${dt.getFullYear()}${String(dt.getMonth() + 1).padStart(2, '0')}${String(dt.getDate()).padStart(2, '0')}T${String(dt.getHours()).padStart(2, '0')}${String(dt.getMinutes()).padStart(2, '0')}00`;
    datesParam = `${fmt(start)}/${fmt(end)}`;
  }
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: todo.title,
    dates: datesParam,
    details: todo.notes || 'Created with SmartTodo',
  });
  if (todo.dailyRepeat) {
    params.set('recur', 'RRULE:FREQ=DAILY');
  }
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function getReminderBadgeText(
  todo: Todo,
  settings: ReminderSettings
): string {
  if (todo.reminderTiming === 'none') return 'No reminder';
  const slots = getReminderSlotsForTodo(todo, settings);
  if (slots.length === 0) return 'No reminder';
  if (slots.length === 1) return slots[0].label;
  return `${slots.length} alerts · ${slots.map((s) => s.label).join(' & ')}`;
}

export function downloadTodoAsICS(todo: Todo, settings: ReminderSettings): void {
  const [y, m, d] = todo.dueDate.split('-');
  const timePart = todo.dueTime ? todo.dueTime.replace(':', '') + '00' : '090000';
  const dtStart = `${y}${m}${d}T${timePart}`;

  const slots = getReminderSlotsForTodo(todo, settings);
  const alarms = slots
    .map((slot) => {
      const ay = slot.triggerAt.getFullYear();
      const am = String(slot.triggerAt.getMonth() + 1).padStart(2, '0');
      const ad = String(slot.triggerAt.getDate()).padStart(2, '0');
      const ah = String(slot.triggerAt.getHours()).padStart(2, '0');
      const amin = String(slot.triggerAt.getMinutes()).padStart(2, '0');
      return [
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:Reminder: ${todo.title}`,
        `TRIGGER;VALUE=DATE-TIME:${ay}${am}${ad}T${ah}${amin}00`,
        'END:VALARM',
      ].join('\r\n');
    })
    .join('\r\n');

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Remindly//To-Do App//EN',
    'BEGIN:VEVENT',
    `UID:${todo.id}@remindly.local`,
    `DTSTART:${dtStart}`,
    `SUMMARY:${todo.title}`,
    `DESCRIPTION:${(todo.notes || '').replace(/\n/g, '\\n')}`,
    alarms,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${todo.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'task'}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
