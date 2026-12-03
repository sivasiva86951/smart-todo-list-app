import type { VercelRequest, VercelResponse } from '@vercel/node';
import { dispatchAllChannels } from './_lib/dispatch';
import { getAllUserRecords, saveUserRecord, SyncedTodo, UserSyncRecord } from './_lib/store';

function toUtcTimestamp(
  dateStr: string,
  timeStr: string,
  timezoneOffsetMinutes: number
): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  // Date.UTC treats inputs as UTC; add timezoneOffsetMinutes (JS getTimezoneOffset = UTC - local)
  return Date.UTC(y, m - 1, d, hh, mm, 0, 0) + timezoneOffsetMinutes * 60 * 1000;
}

function getDueSlots(todo: SyncedTodo, rec: UserSyncRecord) {
  if (todo.completed || todo.reminderTiming === 'none') {
    return [];
  }
  const effectiveDate = todo.dailyRepeat
    ? new Date(Date.now() - rec.timezoneOffsetMinutes * 60 * 1000)
        .toISOString()
        .slice(0, 10)
    : todo.dueDate;
  if (!effectiveDate) return [];

  const slots: { key: string; label: string; triggerUtc: number }[] = [];
  const [y, m, d] = effectiveDate.split('-').map(Number);
  const custom = todo.customReminder;

  if (custom?.oneHourBefore && todo.dueTime) {
    const dueUtc = toUtcTimestamp(
      effectiveDate,
      todo.dueTime,
      rec.timezoneOffsetMinutes
    );
    slots.push({
      key: `${todo.id}_1h_${effectiveDate}_${todo.dueTime}`,
      label: '1 Hour Before Reminder',
      triggerUtc: dueUtc - 60 * 60 * 1000,
    });
  }

  if (custom?.halfHourBefore && todo.dueTime) {
    const dueUtc = toUtcTimestamp(
      effectiveDate,
      todo.dueTime,
      rec.timezoneOffsetMinutes
    );
    slots.push({
      key: `${todo.id}_30m_${effectiveDate}_${todo.dueTime}`,
      label: '30 Min Before Reminder',
      triggerUtc: dueUtc - 30 * 60 * 1000,
    });
  }

  if (custom?.tenMinBefore && todo.dueTime) {
    const dueUtc = toUtcTimestamp(
      effectiveDate,
      todo.dueTime,
      rec.timezoneOffsetMinutes
    );
    slots.push({
      key: `${todo.id}_10m_${effectiveDate}_${todo.dueTime}`,
      label: '10 Min Before Reminder',
      triggerUtc: dueUtc - 10 * 60 * 1000,
    });
  }

  if (custom?.fiveMinBefore && todo.dueTime) {
    const dueUtc = toUtcTimestamp(
      effectiveDate,
      todo.dueTime,
      rec.timezoneOffsetMinutes
    );
    slots.push({
      key: `${todo.id}_5m_${effectiveDate}_${todo.dueTime}`,
      label: '5 Min Before Reminder',
      triggerUtc: dueUtc - 5 * 60 * 1000,
    });
  }

  if (
    custom?.customMinutesBefore &&
    custom.customMinutesBefore > 0 &&
    todo.dueTime
  ) {
    const dueUtc = toUtcTimestamp(
      effectiveDate,
      todo.dueTime,
      rec.timezoneOffsetMinutes
    );
    slots.push({
      key: `${todo.id}_cm${custom.customMinutesBefore}_${effectiveDate}_${todo.dueTime}`,
      label: `${custom.customMinutesBefore} Min Before Reminder`,
      triggerUtc: dueUtc - custom.customMinutesBefore * 60 * 1000,
    });
  }

  const prevEnabled = custom
    ? custom.previousDayEnabled
    : todo.reminderTiming === 'previous_day' || todo.reminderTiming === 'both';
  const sameEnabled = custom
    ? custom.sameDayEnabled
    : todo.reminderTiming === 'same_day_before_9am' ||
      todo.reminderTiming === 'both';

  if (prevEnabled) {
    const prevDate = new Date(Date.UTC(y, m - 1, d - 1));
    const prevISO = prevDate.toISOString().slice(0, 10);
    const time = custom?.previousDayTime || rec.settings.previousDayTime || '18:00';
    slots.push({
      key: `${todo.id}_prev_${effectiveDate}_${time}`,
      label: 'Previous Day Reminder',
      triggerUtc: toUtcTimestamp(prevISO, time, rec.timezoneOffsetMinutes),
    });
  }

  if (sameEnabled) {
    const time = custom?.sameDayTime || rec.settings.sameDayMorningTime || '08:30';
    slots.push({
      key: `${todo.id}_same_${effectiveDate}_${time}`,
      label: todo.dailyRepeat ? 'Daily Reminder' : 'Same Day Reminder',
      triggerUtc: toUtcTimestamp(effectiveDate, time, rec.timezoneOffsetMinutes),
    });
  }

  if (custom?.exactEnabled && custom.exactDate && custom.exactTime) {
    slots.push({
      key: `${todo.id}_exact_${custom.exactDate}_${custom.exactTime}`,
      label: 'Custom Reminder',
      triggerUtc: toUtcTimestamp(
        custom.exactDate,
        custom.exactTime,
        rec.timezoneOffsetMinutes
      ),
    });
  }

  return slots;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const records = await getAllUserRecords();
    const now = Date.now();
    let dispatchedCount = 0;

    for (const rec of records) {
      const sentSet = new Set(rec.sentKeys || []);
      let changed = false;

      for (const todo of rec.todos) {
        const slots = getDueSlots(todo, rec);
        for (const slot of slots) {
          // Send if trigger time has passed within the last 24 hours and not yet sent
          const ageMs = now - slot.triggerUtc;
          if (ageMs >= 0 && ageMs <= 24 * 60 * 60 * 1000 && !sentSet.has(slot.key)) {
            await dispatchAllChannels(rec.channels, rec.pushSubscription, {
              title: `${slot.label}: ${todo.title}`,
              body: `Due ${todo.dueDate}${todo.dueTime ? ` at ${todo.dueTime}` : ''} (${todo.category})`,
              tag: slot.key,
              task: {
                title: todo.title,
                dueDate: todo.dueDate,
                dueTime: todo.dueTime,
                category: todo.category,
                priority: todo.priority,
                dailyRepeat: todo.dailyRepeat,
              },
            });
            sentSet.add(slot.key);
            dispatchedCount++;
            changed = true;
          }
        }
      }

      if (changed) {
        rec.sentKeys = Array.from(sentSet).slice(-200);
        await saveUserRecord(rec);
      }
    }

    return res.status(200).json({ ok: true, dispatchedCount });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Cron execution failed',
    });
  }
}
