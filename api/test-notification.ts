import type { VercelRequest, VercelResponse } from '@vercel/node';
import { dispatchAllChannels } from './_lib/dispatch';
import { ChannelConfig } from './_lib/store';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { channels, pushSubscription, title, body, task } = req.body as {
      channels: ChannelConfig;
      pushSubscription?: unknown;
      title?: string;
      body?: string;
      task?: {
        title: string;
        dueDate?: string;
        dueTime?: string;
        category?: string;
        priority?: string;
        notes?: string;
        dailyRepeat?: boolean;
      };
    };

    if (!channels) {
      return res.status(400).json({ error: 'channels config is required' });
    }

    const results = await dispatchAllChannels(channels, pushSubscription, {
      title: title || (task ? `Task Reminder: ${task.title}` : 'SmartTodo Task Reminder'),
      body:
        body ||
        (task
          ? `Due ${task.dueDate || 'Today'}${task.dueTime ? ` at ${task.dueTime}` : ''} (${task.category || 'Work'})`
          : 'Your SmartTodo Email and Web Push reminders are active.'),
      tag: `test_${Date.now()}`,
      task: task || {
        title: 'Sample Task Reminder',
        dueDate: new Date().toISOString().slice(0, 10),
        dueTime: '09:30',
        category: 'Work',
        priority: 'medium',
      },
    });

    if (results.length === 0) {
      return res.status(200).json({
        ok: true,
        results: [
          {
            channel: 'webPush',
            status: 'skipped',
            detail: 'Enable at least one channel (Email or Web Push) to test.',
          },
        ],
      });
    }

    return res.status(200).json({ ok: true, results });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Test dispatch failed',
    });
  }
}
