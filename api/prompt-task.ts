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
    const { prompt, userId = 'default_user', timezoneOffsetMinutes = -330 } =
      (req.body || {}) as {
        prompt?: string;
        userId?: string;
        timezoneOffsetMinutes?: number;
      };

    if (!prompt || !prompt.trim()) {
      return res.status(400).json({ error: 'prompt is required' });
    }

    const existing = await getUserRecord(userId);
    const newTask = parseServerTaskPrompt(prompt, timezoneOffsetMinutes);

    const record: UserSyncRecord = {
      userId,
      timezoneOffsetMinutes:
        existing?.timezoneOffsetMinutes ?? timezoneOffsetMinutes,
      todos: [newTask, ...(existing?.todos || [])],
      settings: existing?.settings ?? {
        previousDayTime: '18:00',
        sameDayMorningTime: '08:30',
      },
      channels: existing?.channels ?? {
        emailEnabled: false,
        emailAddress: '',
        whatsappEnabled: false,
        whatsappNumber: '',
        smsEnabled: false,
        smsNumber: '',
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
