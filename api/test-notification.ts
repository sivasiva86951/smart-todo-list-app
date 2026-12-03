import type { VercelRequest, VercelResponse } from '@vercel/node';
import { dispatchAllChannels } from './_lib/dispatch';
import { ChannelConfig } from './_lib/store';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { channels, pushSubscription, title, body } = req.body as {
      channels: ChannelConfig;
      pushSubscription?: unknown;
      title?: string;
      body?: string;
    };

    if (!channels) {
      return res.status(400).json({ error: 'channels config is required' });
    }

    const results = await dispatchAllChannels(channels, pushSubscription, {
      title: title || 'Remindly Test Alert',
      body:
        body ||
        'Your multi-channel reminder (Email / WhatsApp / SMS / Web Push) is connected!',
      tag: `test_${Date.now()}`,
    });

    if (results.length === 0) {
      return res.status(200).json({
        ok: true,
        results: [
          {
            channel: 'webPush',
            status: 'skipped',
            detail: 'Enable at least one channel (Email, WhatsApp, SMS, or Web Push) to test.',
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
