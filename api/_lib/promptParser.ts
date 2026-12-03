import { SyncedTodo } from './store';

const MONTHS: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

function formatUTCDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseServerTaskPrompt(
  rawInput: string,
  timezoneOffsetMinutes = -330,
  explicitCategory?: string
): SyncedTodo {
  let text = String(rawInput || '').trim();
  const localNow = new Date(Date.now() - timezoneOffsetMinutes * 60 * 1000);
  let dueDate = formatUTCDate(localNow);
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

  // 1. Extract explicit reminder intervals BEFORE date/time matching
  let hasExplicitReminders = false;
  let oneHourBefore = false;
  let halfHourBefore = false;
  let tenMinBefore = false;
  let fiveMinBefore = false;
  let customMinutesBefore: number | undefined;

  text = text.replace(
    /\b(\d+)\s*(hours?|hrs?|h|minutes?|mins?|m)\s*(before|prior|ahead|earlier)\b/gi,
    (_m, numStr: string, unit: string) => {
      hasExplicitReminders = true;
      const n = Number(numStr);
      const isHour = /^h/i.test(unit);
      const mins = isHour ? n * 60 : n;
      if (mins === 60) oneHourBefore = true;
      else if (mins === 30) halfHourBefore = true;
      else if (mins === 10) tenMinBefore = true;
      else if (mins === 5) fiveMinBefore = true;
      else if (mins > 0) customMinutesBefore = mins;
      return '';
    }
  );

  // 2. Extract explicit dates BEFORE time matching so "Dec 4" is never read as "04:00"
  const isoMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    dueDate = isoMatch[1];
    text = text.replace(isoMatch[0], '');
  } else {
    const monthNames = Object.keys(MONTHS).join('|');
    const monthFirst = text.match(
      new RegExp(`\\b(${monthNames})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(\\d{4}))?\\b`, 'i')
    );
    const dayFirst = text.match(
      new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${monthNames})\\.?(?:,?\\s*(\\d{4}))?\\b`, 'i')
    );
    const mMatch = monthFirst || dayFirst;
    if (mMatch) {
      const monthKey = (monthFirst ? mMatch[1] : mMatch[2]).toLowerCase();
      const dayNum = Number(monthFirst ? mMatch[2] : mMatch[1]);
      const yearNum = mMatch[3] ? Number(mMatch[3]) : localNow.getUTCFullYear();
      const monthIdx = MONTHS[monthKey];
      if (monthIdx !== undefined && dayNum >= 1 && dayNum <= 31) {
        const target = new Date(Date.UTC(yearNum, monthIdx, dayNum));
        // If no year was given and date is more than 1 day in the past, roll to next year
        if (!mMatch[3] && target.getTime() < localNow.getTime() - 24 * 60 * 60 * 1000) {
          target.setUTCFullYear(yearNum + 1);
        }
        dueDate = formatUTCDate(target);
        text = text.replace(mMatch[0], '');
      }
    } else if (/\btomorrow\b/i.test(text)) {
      const t = new Date(localNow);
      t.setUTCDate(t.getUTCDate() + 1);
      dueDate = formatUTCDate(t);
      text = text.replace(/\btomorrow\b/gi, '');
    } else if (/\btoday\b/i.test(text)) {
      text = text.replace(/\btoday\b/gi, '');
    }
  }

  // 3. Extract time-of-day hints and explicit times
  const isEve = /\b(eve|evening|night|afternoon)\b/i.test(text);
  const isMorn = /\b(morning|morn)\b/i.test(text);
  const isNoon = /\bnoon\b/i.test(text);
  text = text.replace(/\b(eve|evening|night|afternoon|noon|morning|morn)\b/gi, '');

  // Prefer explicit HH:MM (am/pm) or H am/pm or "at H"
  const explicitTimeMatch =
    text.match(/\b(?:at\s+)?(\d{1,2}):(\d{2})\s*(am|pm)?\b/i) ||
    text.match(/\b(?:at\s+)?(\d{1,2})\s*(am|pm)\b/i) ||
    text.match(/\bat\s+(\d{1,2})\b/i);

  if (explicitTimeMatch) {
    let hour = Number(explicitTimeMatch[1]);
    const hasColon = explicitTimeMatch[0].includes(':');
    const min = hasColon && explicitTimeMatch[2] ? Number(explicitTimeMatch[2]) : 0;
    const mer = (hasColon ? explicitTimeMatch[3] : explicitTimeMatch[2])?.toLowerCase();
    if (mer === 'pm' && hour < 12) hour += 12;
    else if (mer === 'am' && hour === 12) hour = 0;
    else if (!mer && isEve && hour < 12) hour += 12;
    if (hour >= 0 && hour <= 23 && min >= 0 && min <= 59) {
      dueTime = `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
      text = text.replace(explicitTimeMatch[0], '');
    }
  } else if (isNoon) {
    dueTime = '12:00';
  } else if (isEve) {
    dueTime = '18:00';
  } else if (isMorn) {
    dueTime = '09:00';
  }

  const title =
    text
      .replace(/\b(remind(?:er|ers)?(?:\s+me)?|with\s+reminders?)\b/gi, '')
      .replace(/[,;]+/g, ' ')
      .replace(/\b(at|on|for|and|with)\s*$/i, '')
      .replace(/\s{2,}/g, ' ')
      .trim() || rawInput.trim();

  return {
    id: `ai_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title,
    dueDate,
    dueTime,
    category,
    priority,
    dailyRepeat,
    reminderTiming: dueTime ? 'custom' : 'none',
    customReminder: {
      previousDayEnabled: false,
      previousDayTime: '18:00',
      sameDayEnabled: false,
      sameDayTime: '08:30',
      oneHourBefore,
      halfHourBefore,
      tenMinBefore: hasExplicitReminders ? tenMinBefore : Boolean(dueTime),
      fiveMinBefore: hasExplicitReminders ? fiveMinBefore : Boolean(dueTime),
      customMinutesBefore,
    },
    completed: false,
  };
}
