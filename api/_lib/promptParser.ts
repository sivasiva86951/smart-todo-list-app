import { SyncedTodo } from './store';

export function parseServerTaskPrompt(
  rawInput: string,
  timezoneOffsetMinutes = -330,
  explicitCategory?: string
): SyncedTodo {
  let text = String(rawInput || '').trim();
  const localNow = new Date(Date.now() - timezoneOffsetMinutes * 60 * 1000);
  let dueDate = localNow.toISOString().slice(0, 10);
  let dueTime: string | undefined;
  let dailyRepeat = false;
  let priority = 'medium';
  let category = explicitCategory || 'Work';

  if (/\b(recurring\s*daily|daily|every\s*day|everyday)\b/i.test(text)) {
    dailyRepeat = true;
    text = text.replace(/\b(recurring\s*daily|daily|every\s*day|everyday)\b/gi, '');
  }

  if (/\b(urgent|asap|high\s*priority|important)\b/i.test(text)) {
    priority = 'high';
  } else if (/\b(low\s*priority)\b/i.test(text)) {
    priority = 'low';
  }

  if (!explicitCategory) {
    const lower = text.toLowerCase();
    if (/\b(gym|doctor|dentist|run|workout|medicine|health)\b/i.test(lower)) {
      category = 'Health';
    } else if (/\b(buy|groceries|shop|errand|pickup)\b/i.test(lower)) {
      category = 'Errands';
    } else if (/\b(family|home|dinner|birthday|call)\b/i.test(lower)) {
      category = 'Personal';
    }
  }

  if (/\btomorrow\b/i.test(text)) {
    const t = new Date(localNow);
    t.setUTCDate(t.getUTCDate() + 1);
    dueDate = t.toISOString().slice(0, 10);
    text = text.replace(/\btomorrow\b/gi, '');
  } else if (/\btoday\b/i.test(text)) {
    text = text.replace(/\btoday\b/gi, '');
  }

  const isEve = /\b(eve|evening|night|afternoon|noon)\b/i.test(text);
  const isMorn = /\b(morning|morn)\b/i.test(text);
  text = text.replace(/\b(eve|evening|night|afternoon|noon|morning|morn)\b/gi, '');

  const timeMatch = text.match(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i);
  if (timeMatch) {
    let hour = Number(timeMatch[1]);
    const min = timeMatch[2] ? Number(timeMatch[2]) : 0;
    const mer = timeMatch[3]?.toLowerCase();
    if (mer === 'pm' && hour < 12) hour += 12;
    else if (mer === 'am' && hour === 12) hour = 0;
    else if (!mer && isEve && hour < 12) hour += 12;
    dueTime = `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    text = text.replace(timeMatch[0], '');
  } else if (isEve) {
    dueTime = '18:00';
  } else if (isMorn) {
    dueTime = '09:00';
  }

  const title = text.replace(/\b(at|on|for)\s*$/i, '').replace(/\s{2,}/g, ' ').trim() || rawInput.trim();

  return {
    id: `ai_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title,
    dueDate,
    dueTime,
    category,
    priority,
    dailyRepeat,
    reminderTiming: dueTime ? 'custom' : 'same_day_before_9am',
    customReminder: {
      previousDayEnabled: false,
      previousDayTime: '18:00',
      sameDayEnabled: !dueTime,
      sameDayTime: '08:30',
      oneHourBefore: Boolean(dueTime),
      halfHourBefore: Boolean(dueTime),
      tenMinBefore: Boolean(dueTime),
      fiveMinBefore: Boolean(dueTime),
    },
    completed: false,
  };
}
