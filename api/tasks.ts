import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  getStorageBackend,
  getUserRecord,
  saveUserRecord,
  SyncedTodo,
  UserSyncRecord,
} from './_lib/store';

function buildRecordWithTodos(
  userId: string,
  existing: UserSyncRecord | null,
  todos: SyncedTodo[]
): UserSyncRecord {
  return {
    userId,
    timezoneOffsetMinutes: existing?.timezoneOffsetMinutes ?? -330,
    todos,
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
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const rawUserId =
    req.method === 'GET' || req.method === 'DELETE'
      ? req.query.userId
      : (req.body as { userId?: string } | undefined)?.userId ?? req.query.userId;
  const userId = String(rawUserId || 'default_user').trim().toLowerCase();

  try {
    if (req.method === 'GET') {
      const record = await getUserRecord(userId);
      const hasDatabase = Boolean(
        (process.env.UPSTASH_REDIS_REST_URL &&
          process.env.UPSTASH_REDIS_REST_TOKEN) ||
          (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN)
      );
      return res.status(200).json({
        ok: true,
        hasDatabase,
        storageBackend: getStorageBackend(),
        userId,
        todos: record?.todos || [],
        categories: record?.categories || null,
        updatedAt: record?.updatedAt || null,
      });
    }

    if (req.method === 'POST') {
      const body = (req.body || {}) as Record<string, unknown>;
      const title = String(body.title || '').trim();
      const dueDate = String(body.dueDate || '').trim();
      if (!title || !dueDate) {
        return res.status(400).json({
          error: 'title and dueDate (YYYY-MM-DD) are required.',
        });
      }
      const existing = await getUserRecord(userId);
      const dueTime = body.dueTime ? String(body.dueTime).trim() : undefined;
      const hasCustomToggle =
        body.oneHourBefore !== undefined ||
        body.halfHourBefore !== undefined ||
        body.tenMinBefore !== undefined ||
        body.fiveMinBefore !== undefined ||
        body.customMinutesBefore !== undefined ||
        body.previousDayEnabled !== undefined ||
        body.sameDayEnabled !== undefined;

      const newTask: SyncedTodo = {
        id: `ai_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title,
        dueDate,
        dueTime,
        category: body.category ? String(body.category) : 'Work',
        priority: body.priority ? String(body.priority) : 'medium',
        dailyRepeat: Boolean(body.dailyRepeat),
        reminderTiming: dueTime || hasCustomToggle ? 'custom' : 'none',
        customReminder: {
          previousDayEnabled: Boolean(body.previousDayEnabled),
          previousDayTime: existing?.settings?.previousDayTime || '18:00',
          sameDayEnabled: Boolean(body.sameDayEnabled),
          sameDayTime: existing?.settings?.sameDayMorningTime || '08:30',
          oneHourBefore: Boolean(body.oneHourBefore),
          halfHourBefore: Boolean(body.halfHourBefore),
          tenMinBefore:
            body.tenMinBefore !== undefined
              ? Boolean(body.tenMinBefore)
              : Boolean(dueTime) && !hasCustomToggle,
          fiveMinBefore:
            body.fiveMinBefore !== undefined
              ? Boolean(body.fiveMinBefore)
              : Boolean(dueTime) && !hasCustomToggle,
          customMinutesBefore:
            typeof body.customMinutesBefore === 'number'
              ? body.customMinutesBefore
              : undefined,
        },
        completed: false,
      };

      await saveUserRecord(
        buildRecordWithTodos(userId, existing, [newTask, ...(existing?.todos || [])])
      );
      return res.status(200).json({ ok: true, task: newTask });
    }

    if (req.method === 'PATCH') {
      const body = (req.body || {}) as Record<string, unknown>;
      const taskId = String(body.taskId || '');
      if (!taskId) return res.status(400).json({ error: 'taskId is required.' });
      const existing = await getUserRecord(userId);
      if (!existing) {
        return res.status(404).json({ error: `No tasks found for ${userId}.` });
      }
      let updated: SyncedTodo | null = null;
      const nextTodos = existing.todos.map((t) => {
        if (t.id !== taskId) return t;
        const baseCustom = t.customReminder || {
          previousDayEnabled: false,
          previousDayTime: existing.settings?.previousDayTime || '18:00',
          sameDayEnabled: false,
          sameDayTime: existing.settings?.sameDayMorningTime || '08:30',
          oneHourBefore: false,
          halfHourBefore: false,
          tenMinBefore: true,
          fiveMinBefore: false,
        };
        const nextDueTime =
          body.dueTime !== undefined ? String(body.dueTime) : t.dueTime;
        updated = {
          ...t,
          title: body.title !== undefined ? String(body.title) : t.title,
          dueDate: body.dueDate !== undefined ? String(body.dueDate) : t.dueDate,
          dueTime: nextDueTime,
          category: body.category !== undefined ? String(body.category) : t.category,
          priority: body.priority !== undefined ? String(body.priority) : t.priority,
          dailyRepeat:
            body.dailyRepeat !== undefined ? Boolean(body.dailyRepeat) : t.dailyRepeat,
          completed:
            body.completed !== undefined ? Boolean(body.completed) : t.completed,
          reminderTiming: nextDueTime ? 'custom' : t.reminderTiming,
          customReminder: {
            ...baseCustom,
            oneHourBefore:
              body.oneHourBefore !== undefined
                ? Boolean(body.oneHourBefore)
                : baseCustom.oneHourBefore,
            halfHourBefore:
              body.halfHourBefore !== undefined
                ? Boolean(body.halfHourBefore)
                : baseCustom.halfHourBefore,
            tenMinBefore:
              body.tenMinBefore !== undefined
                ? Boolean(body.tenMinBefore)
                : baseCustom.tenMinBefore,
            fiveMinBefore:
              body.fiveMinBefore !== undefined
                ? Boolean(body.fiveMinBefore)
                : baseCustom.fiveMinBefore,
            customMinutesBefore:
              typeof body.customMinutesBefore === 'number'
                ? body.customMinutesBefore
                : baseCustom.customMinutesBefore,
            previousDayEnabled:
              body.previousDayEnabled !== undefined
                ? Boolean(body.previousDayEnabled)
                : baseCustom.previousDayEnabled,
            sameDayEnabled:
              body.sameDayEnabled !== undefined
                ? Boolean(body.sameDayEnabled)
                : baseCustom.sameDayEnabled,
          },
        };
        return updated;
      });
      if (!updated) return res.status(404).json({ error: `Task ${taskId} not found.` });
      await saveUserRecord(buildRecordWithTodos(userId, existing, nextTodos));
      return res.status(200).json({ ok: true, task: updated });
    }

    if (req.method === 'DELETE') {
      const taskId = String(
        req.query.taskId || (req.body as { taskId?: string } | undefined)?.taskId || ''
      );
      if (!taskId) return res.status(400).json({ error: 'taskId is required.' });
      const existing = await getUserRecord(userId);
      if (existing) {
        const nextTodos = existing.todos.filter((t) => t.id !== taskId);
        await saveUserRecord(buildRecordWithTodos(userId, existing, nextTodos));
      }
      return res.status(200).json({ ok: true, deletedTaskId: taskId });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Task operation failed',
    });
  }
}
