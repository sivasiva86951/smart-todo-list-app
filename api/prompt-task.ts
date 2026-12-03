import type { VercelRequest, VercelResponse } from '@vercel/node';
import { parseServerTaskPrompt } from './_lib/promptParser';
import { getUserRecord, saveUserRecord, UserSyncRecord } from './_lib/store';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const {
      prompt,
      category,
      dueDate,
      dueTime,
      priority,
      dailyRepeat,
      oneHourBefore,
      halfHourBefore,
      tenMinBefore,
      fiveMinBefore,
      customMinutesBefore,
      userId: rawUserId = 'default_user',
      timezoneOffsetMinutes = -330,
    } = (req.body || {}) as {
      prompt?: string;
      category?: string;
      dueDate?: string;
      dueTime?: string;
      priority?: string;
      dailyRepeat?: boolean;
      oneHourBefore?: boolean;
      halfHourBefore?: boolean;
      tenMinBefore?: boolean;
      fiveMinBefore?: boolean;
      customMinutesBefore?: number;
      userId?: string;
      timezoneOffsetMinutes?: number;
    };

    if (!prompt || !prompt.trim()) {
      return res.status(400).json({ error: 'prompt is required' });
    }

    const userId = String(rawUserId).trim().toLowerCase();
    const existing = await getUserRecord(userId);
    const newTask = parseServerTaskPrompt(
      prompt,
      existing?.timezoneOffsetMinutes ?? timezoneOffsetMinutes,
      category
    );

    if (dueDate) newTask.dueDate = dueDate;
    if (dueTime) {
      newTask.dueTime = dueTime;
      newTask.reminderTiming = 'custom';
    }
    if (priority) newTask.priority = priority;
    if (dailyRepeat !== undefined) newTask.dailyRepeat = Boolean(dailyRepeat);
    if (newTask.customReminder) {
      if (oneHourBefore !== undefined)
        newTask.customReminder.oneHourBefore = Boolean(oneHourBefore);
      if (halfHourBefore !== undefined)
        newTask.customReminder.halfHourBefore = Boolean(halfHourBefore);
      if (tenMinBefore !== undefined)
        newTask.customReminder.tenMinBefore = Boolean(tenMinBefore);
      if (fiveMinBefore !== undefined)
        newTask.customReminder.fiveMinBefore = Boolean(fiveMinBefore);
      if (typeof customMinutesBefore === 'number')
        newTask.customReminder.customMinutesBefore = customMinutesBefore;
    }

    const record: UserSyncRecord = {
      userId,
      timezoneOffsetMinutes:
        existing?.timezoneOffsetMinutes ?? timezoneOffsetMinutes,
      todos: [newTask, ...(existing?.todos || [])],
      categories: existing?.categories,
      settings: existing?.settings ?? {
        previousDayTime: '18:00',
        sameDayMorningTime: '08:30',
      },
      channels: existing?.channels ?? {
        emailEnabled: false,
        emailAddress: '',
        webPushEnabled: false,
      },
      pushSubscription: existing?.pushSubscription,
      sentKeys: existing?.sentKeys ?? [],
      updatedAt: new Date().toISOString(),
    };

    await saveUserRecord(record);

    return res.status(200).json({
      ok: true,
      task: newTask,
      message: `Created "${newTask.title}" (${newTask.dueDate}${newTask.dueTime ? ` at ${newTask.dueTime}` : ''})${newTask.dailyRepeat ? ' [Daily]' : ''}`,
    });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to create task',
    });
  }
}
