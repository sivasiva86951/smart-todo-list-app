import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getUserRecord, saveUserRecord, UserSyncRecord } from './_lib/store';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = req.body as Partial<UserSyncRecord>;
    if (!body?.userId) {
      return res.status(400).json({ error: 'userId is required' });
    }

    const existing = await getUserRecord(body.userId);
    const record: UserSyncRecord = {
      userId: body.userId,
      timezoneOffsetMinutes: body.timezoneOffsetMinutes ?? 0,
      todos: body.todos ?? existing?.todos ?? [],
      settings: body.settings ??
        existing?.settings ?? {
          previousDayTime: '18:00',
          sameDayMorningTime: '08:30',
        },
      channels: body.channels ??
        existing?.channels ?? {
          emailEnabled: false,
          emailAddress: '',
          whatsappEnabled: false,
          whatsappNumber: '',
          smsEnabled: false,
          smsNumber: '',
          webPushEnabled: false,
        },
      pushSubscription:
        body.pushSubscription !== undefined
          ? body.pushSubscription
          : existing?.pushSubscription,
      sentKeys: existing?.sentKeys ?? [],
      updatedAt: new Date().toISOString(),
    };

    await saveUserRecord(record);
    return res.status(200).json({ ok: true, updatedAt: record.updatedAt });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Sync failed',
    });
  }
}
