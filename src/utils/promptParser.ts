import { Category, CustomReminderConfig, Priority, ReminderSettings } from '../types/todo';
import { getTodayISO, getTomorrowISO, toLocalISODate } from './dateUtils';

export interface ParsedTaskPrompt {
  title: string;
  dueDate: string;
  dueTime?: string;
  priority: Priority;
  category: Category;
  dailyRepeat: boolean;
  customReminder: CustomReminderConfig;
}

const WEEKDAYS: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

function nextWeekdayISO(targetDay: number): string {
  const now = new Date();
  const diff = (targetDay - now.getDay() + 7) % 7 || 7;
  const d = new Date(now);
  d.setDate(now.getDate() + diff);
  return toLocalISODate(d);
}

/**
 * Parses natural-language prompts like:
 * - "Client meeting Eve 6 Pm"
 * - "Daily standup 9:30 AM"
 * - "Tomorrow morning 8 AM Dentist"
 */
export function parseTaskPrompt(
  rawInput: string,
  settings: ReminderSettings
): ParsedTaskPrompt {
  let text = rawInput.trim();
  let dueDate = getTodayISO();
  let dueTime: string | undefined;
  let dailyRepeat = false;
  let priority: Priority = 'medium';
  let category: Category = 'Work';

  const lower = text.toLowerCase();

  // 1. Daily recurrence
  if (/\b(daily|every\s*day|everyday)\b/i.test(text)) {
    dailyRepeat = true;
    text = text.replace(/\b(daily|every\s*day|everyday)\b/gi, '');
  }

  // 2. Priority hints
  if (/\b(urgent|asap|high\s*priority|important)\b/i.test(text)) {
    priority = 'high';
  } else if (/\b(low\s*priority)\b/i.test(text)) {
    priority = 'low';
  }

  // 3. Category hints
  if (/\b(meeting|client|standup|report|sprint|deploy|project)\b/i.test(lower)) {
    category = 'Work';
  } else if (/\b(gym|doctor|dentist|run|workout|medicine|health)\b/i.test(lower)) {
    category = 'Health';
  } else if (/\b(buy|groceries|shop|errand|pickup)\b/i.test(lower)) {
    category = 'Errands';
  } else if (/\b(family|home|dinner|birthday|call)\b/i.test(lower)) {
    category = 'Personal';
  }

  // 4. Date keywords
  if (/\btomorrow\b/i.test(text)) {
    dueDate = getTomorrowISO();
    text = text.replace(/\btomorrow\b/gi, '');
  } else if (/\btoday\b/i.test(text)) {
    dueDate = getTodayISO();
    text = text.replace(/\btoday\b/gi, '');
  } else {
    const wdMatch = text.match(
      /\b(monday|mon|tuesday|tue|wednesday|wed|thursday|thu|friday|fri|saturday|sat|sunday|sun)\b/i
    );
    if (wdMatch) {
      const idx = WEEKDAYS[wdMatch[1].toLowerCase()];
      if (idx !== undefined) {
        dueDate = nextWeekdayISO(idx);
        text = text.replace(wdMatch[0], '');
      }
    }
  }

  // 5. Time-of-day hints
  const hasEveningHint = /\b(eve|evening|night)\b/i.test(text);
  const hasAfternoonHint = /\b(afternoon|noon)\b/i.test(text);
  const hasMorningHint = /\b(morning|morn)\b/i.test(text);

  text = text.replace(/\b(eve|evening|night|afternoon|morning|morn)\b/gi, '');

  // 6. Explicit time match: "6 Pm", "6:30pm", "18:00", "at 6"
  const timeMatch = text.match(
    /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i
  );
  if (timeMatch) {
    let hour = Number(timeMatch[1]);
    const minute = timeMatch[2] ? Number(timeMatch[2]) : 0;
    const meridiem = timeMatch[3]?.toLowerCase();

    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      if (meridiem === 'pm' && hour < 12) hour += 12;
      else if (meridiem === 'am' && hour === 12) hour = 0;
      else if (!meridiem) {
        if ((hasEveningHint || hasAfternoonHint) && hour < 12) {
          hour += 12;
        }
      }
      dueTime = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
      text = text.replace(timeMatch[0], '');
    }
  } else if (hasEveningHint) {
    dueTime = '18:00';
  } else if (hasAfternoonHint) {
    dueTime = '14:00';
  } else if (hasMorningHint) {
    dueTime = '09:00';
  }

  // Clean up leftover punctuation/spaces
  const cleanTitle = text
    .replace(/\b(at|on|for)\s*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  const customReminder: CustomReminderConfig = {
    previousDayEnabled: false,
    previousDayTime: settings.previousDayTime,
    sameDayEnabled: !dueTime,
    sameDayTime: settings.sameDayMorningTime,
    oneHourBefore: Boolean(dueTime),
    halfHourBefore: Boolean(dueTime),
    tenMinBefore: Boolean(dueTime),
    fiveMinBefore: Boolean(dueTime),
  };

  return {
    title: cleanTitle || rawInput.trim(),
    dueDate,
    dueTime,
    priority,
    category,
    dailyRepeat,
    customReminder,
  };
}
