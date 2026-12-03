import type { VercelRequest, VercelResponse } from '@vercel/node';
import { parseServerTaskPrompt } from './_lib/promptParser';
import {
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
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method === 'GET') {
    return res.status(200).json({
      name: 'smarttodo-mcp',
      version: '1.1.0',
      transport: 'streamable-http',
      tools: [
        'create_task',
        'create_task_from_prompt',
        'update_task',
        'delete_task',
        'list_tasks',
        'complete_task',
      ],
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { id, method, params } = (req.body || {}) as {
    id?: string | number;
    method?: string;
    params?: {
      name?: string;
      arguments?: Record<string, unknown>;
    };
  };

  if (method === 'initialize') {
    return res.status(200).json({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'smarttodo-mcp', version: '1.1.0' },
      },
    });
  }

  if (method === 'tools/list') {
    return res.status(200).json({
      jsonrpc: '2.0',
      id,
      result: {
        tools: [
          {
            name: 'create_task',
            description:
              'Create a SmartTodo task with exact structured fields (title, dueDate YYYY-MM-DD, dueTime HH:mm, category, priority, and exact reminder toggles). Prefer this tool whenever exact date, time, or reminder offsets are known.',
            inputSchema: {
              type: 'object',
              properties: {
                title: { type: 'string', description: 'Task title' },
                dueDate: {
                  type: 'string',
                  description: 'Due date in YYYY-MM-DD format (e.g. 2026-12-04)',
                },
                dueTime: {
                  type: 'string',
                  description: 'Due time in 24-hour HH:mm format (e.g. 11:00 or 18:30)',
                },
                category: {
                  type: 'string',
                  description: 'Task category (e.g. Work, Personal, Health, Errands, Finance, Other)',
                },
                priority: {
                  type: 'string',
                  enum: ['low', 'medium', 'high'],
                  description: 'Task priority',
                },
                dailyRepeat: {
                  type: 'boolean',
                  description: 'Repeat daily at the same time',
                },
                oneHourBefore: { type: 'boolean', description: 'Send alert 1 hour before dueTime' },
                halfHourBefore: { type: 'boolean', description: 'Send alert 30 minutes before dueTime' },
                tenMinBefore: { type: 'boolean', description: 'Send alert 10 minutes before dueTime' },
                fiveMinBefore: { type: 'boolean', description: 'Send alert 5 minutes before dueTime' },
                customMinutesBefore: {
                  type: 'number',
                  description: 'Optional custom reminder in minutes before dueTime',
                },
                previousDayEnabled: { type: 'boolean', description: 'Send alert the evening before' },
                sameDayEnabled: { type: 'boolean', description: 'Send alert on the morning of dueDate' },
                userId: { type: 'string', description: 'SmartTodo Sync ID (user email)' },
              },
              required: ['title', 'dueDate'],
            },
          },
          {
            name: 'create_task_from_prompt',
            description:
              'Create a SmartTodo task from a natural-language prompt (supports dates like "Dec 4", times like "11:00 AM", and reminders like "30 minutes before and 10 minutes before") with optional structured overrides.',
            inputSchema: {
              type: 'object',
              properties: {
                prompt: { type: 'string', description: 'Natural language task prompt' },
                category: {
                  type: 'string',
                  description: 'Category to assign this task to (e.g. Work, Personal, Health, Errands, Other)',
                },
                dueDate: { type: 'string', description: 'Optional YYYY-MM-DD override' },
                dueTime: { type: 'string', description: 'Optional 24-hour HH:mm override' },
                halfHourBefore: { type: 'boolean' },
                tenMinBefore: { type: 'boolean' },
                fiveMinBefore: { type: 'boolean' },
                oneHourBefore: { type: 'boolean' },
                customMinutesBefore: { type: 'number' },
                userId: { type: 'string', description: 'SmartTodo Sync ID (user email)' },
              },
              required: ['prompt'],
            },
          },
          {
            name: 'update_task',
            description:
              'Update an existing SmartTodo task by taskId (change title, dueDate, dueTime, category, priority, dailyRepeat, completed, or reminder toggles).',
            inputSchema: {
              type: 'object',
              properties: {
                taskId: { type: 'string', description: 'ID of the task to update' },
                title: { type: 'string' },
                dueDate: { type: 'string', description: 'YYYY-MM-DD' },
                dueTime: { type: 'string', description: '24-hour HH:mm' },
                category: { type: 'string' },
                priority: { type: 'string', enum: ['low', 'medium', 'high'] },
                dailyRepeat: { type: 'boolean' },
                completed: { type: 'boolean' },
                oneHourBefore: { type: 'boolean' },
                halfHourBefore: { type: 'boolean' },
                tenMinBefore: { type: 'boolean' },
                fiveMinBefore: { type: 'boolean' },
                customMinutesBefore: { type: 'number' },
                previousDayEnabled: { type: 'boolean' },
                sameDayEnabled: { type: 'boolean' },
                userId: { type: 'string', description: 'SmartTodo Sync ID (user email)' },
              },
              required: ['taskId'],
            },
          },
          {
            name: 'delete_task',
            description: 'Delete a SmartTodo task by taskId.',
            inputSchema: {
              type: 'object',
              properties: {
                taskId: { type: 'string' },
                userId: { type: 'string', description: 'SmartTodo Sync ID (user email)' },
              },
              required: ['taskId'],
            },
          },
          {
            name: 'list_tasks',
            description: 'List SmartTodo tasks for a given Sync ID (user email).',
            inputSchema: {
              type: 'object',
              properties: {
                userId: { type: 'string', description: 'SmartTodo Sync ID (user email)' },
              },
            },
          },
          {
            name: 'complete_task',
            description: 'Mark a SmartTodo task as completed by taskId.',
            inputSchema: {
              type: 'object',
              properties: {
                taskId: { type: 'string' },
                userId: { type: 'string', description: 'SmartTodo Sync ID (user email)' },
              },
              required: ['taskId'],
            },
          },
        ],
      },
    });
  }

  if (method === 'tools/call') {
    const toolName = params?.name;
    const args = params?.arguments || {};
    const userId = String(args.userId || 'default_user').trim().toLowerCase();

    if (toolName === 'create_task') {
      const title = String(args.title || '').trim();
      const dueDate = String(args.dueDate || '').trim();
      if (!title || !dueDate) {
        return res.status(200).json({
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: 'title and dueDate (YYYY-MM-DD) are required.' },
        });
      }

      const existing = await getUserRecord(userId);
      const dueTime = args.dueTime ? String(args.dueTime).trim() : undefined;
      const hasAnyCustomToggle =
        args.oneHourBefore !== undefined ||
        args.halfHourBefore !== undefined ||
        args.tenMinBefore !== undefined ||
        args.fiveMinBefore !== undefined ||
        args.customMinutesBefore !== undefined ||
        args.previousDayEnabled !== undefined ||
        args.sameDayEnabled !== undefined;

      const newTask: SyncedTodo = {
        id: `ai_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title,
        dueDate,
        dueTime,
        category: args.category ? String(args.category) : 'Work',
        priority: args.priority ? String(args.priority) : 'medium',
        dailyRepeat: Boolean(args.dailyRepeat),
        reminderTiming: dueTime || hasAnyCustomToggle ? 'custom' : 'none',
        customReminder: {
          previousDayEnabled: Boolean(args.previousDayEnabled),
          previousDayTime: existing?.settings?.previousDayTime || '18:00',
          sameDayEnabled: Boolean(args.sameDayEnabled),
          sameDayTime: existing?.settings?.sameDayMorningTime || '08:30',
          oneHourBefore: Boolean(args.oneHourBefore),
          halfHourBefore: Boolean(args.halfHourBefore),
          tenMinBefore:
            args.tenMinBefore !== undefined
              ? Boolean(args.tenMinBefore)
              : Boolean(dueTime) && !hasAnyCustomToggle,
          fiveMinBefore:
            args.fiveMinBefore !== undefined
              ? Boolean(args.fiveMinBefore)
              : Boolean(dueTime) && !hasAnyCustomToggle,
          customMinutesBefore:
            typeof args.customMinutesBefore === 'number'
              ? args.customMinutesBefore
              : undefined,
        },
        completed: false,
      };

      const record = buildRecordWithTodos(userId, existing, [
        newTask,
        ...(existing?.todos || []),
      ]);
      await saveUserRecord(record);

      return res.status(200).json({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(newTask, null, 2) }],
        },
      });
    }

    if (toolName === 'create_task_from_prompt') {
      const prompt = String(args.prompt || '').trim();
      const category = args.category ? String(args.category) : undefined;
      const existing = await getUserRecord(userId);
      const newTask = parseServerTaskPrompt(
        prompt,
        existing?.timezoneOffsetMinutes ?? -330,
        category
      );

      // Apply optional explicit overrides if provided
      if (args.dueDate) newTask.dueDate = String(args.dueDate);
      if (args.dueTime) {
        newTask.dueTime = String(args.dueTime);
        newTask.reminderTiming = 'custom';
      }
      if (newTask.customReminder) {
        if (args.oneHourBefore !== undefined)
          newTask.customReminder.oneHourBefore = Boolean(args.oneHourBefore);
        if (args.halfHourBefore !== undefined)
          newTask.customReminder.halfHourBefore = Boolean(args.halfHourBefore);
        if (args.tenMinBefore !== undefined)
          newTask.customReminder.tenMinBefore = Boolean(args.tenMinBefore);
        if (args.fiveMinBefore !== undefined)
          newTask.customReminder.fiveMinBefore = Boolean(args.fiveMinBefore);
        if (typeof args.customMinutesBefore === 'number')
          newTask.customReminder.customMinutesBefore = args.customMinutesBefore;
      }

      const record = buildRecordWithTodos(userId, existing, [
        newTask,
        ...(existing?.todos || []),
      ]);
      await saveUserRecord(record);

      return res.status(200).json({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(newTask, null, 2) }],
        },
      });
    }

    if (toolName === 'update_task') {
      const taskId = String(args.taskId || '');
      const existing = await getUserRecord(userId);
      if (!existing) {
        return res.status(200).json({
          jsonrpc: '2.0',
          id,
          error: { code: -32004, message: `No tasks found for userId ${userId}.` },
        });
      }

      let updatedTask: SyncedTodo | null = null;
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
          args.dueTime !== undefined ? String(args.dueTime) : t.dueTime;
        updatedTask = {
          ...t,
          title: args.title !== undefined ? String(args.title) : t.title,
          dueDate: args.dueDate !== undefined ? String(args.dueDate) : t.dueDate,
          dueTime: nextDueTime,
          category: args.category !== undefined ? String(args.category) : t.category,
          priority: args.priority !== undefined ? String(args.priority) : t.priority,
          dailyRepeat:
            args.dailyRepeat !== undefined ? Boolean(args.dailyRepeat) : t.dailyRepeat,
          completed:
            args.completed !== undefined ? Boolean(args.completed) : t.completed,
          reminderTiming: nextDueTime ? 'custom' : t.reminderTiming,
          customReminder: {
            ...baseCustom,
            oneHourBefore:
              args.oneHourBefore !== undefined
                ? Boolean(args.oneHourBefore)
                : baseCustom.oneHourBefore,
            halfHourBefore:
              args.halfHourBefore !== undefined
                ? Boolean(args.halfHourBefore)
                : baseCustom.halfHourBefore,
            tenMinBefore:
              args.tenMinBefore !== undefined
                ? Boolean(args.tenMinBefore)
                : baseCustom.tenMinBefore,
            fiveMinBefore:
              args.fiveMinBefore !== undefined
                ? Boolean(args.fiveMinBefore)
                : baseCustom.fiveMinBefore,
            customMinutesBefore:
              typeof args.customMinutesBefore === 'number'
                ? args.customMinutesBefore
                : baseCustom.customMinutesBefore,
            previousDayEnabled:
              args.previousDayEnabled !== undefined
                ? Boolean(args.previousDayEnabled)
                : baseCustom.previousDayEnabled,
            sameDayEnabled:
              args.sameDayEnabled !== undefined
                ? Boolean(args.sameDayEnabled)
                : baseCustom.sameDayEnabled,
          },
        };
        return updatedTask;
      });

      if (!updatedTask) {
        return res.status(200).json({
          jsonrpc: '2.0',
          id,
          error: { code: -32004, message: `Task ${taskId} not found.` },
        });
      }

      await saveUserRecord(buildRecordWithTodos(userId, existing, nextTodos));
      return res.status(200).json({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(updatedTask, null, 2) }],
        },
      });
    }

    if (toolName === 'delete_task') {
      const taskId = String(args.taskId || '');
      const existing = await getUserRecord(userId);
      if (existing) {
        const nextTodos = existing.todos.filter((t) => t.id !== taskId);
        await saveUserRecord(buildRecordWithTodos(userId, existing, nextTodos));
      }
      return res.status(200).json({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: `Deleted task ${taskId}.` }],
        },
      });
    }

    if (toolName === 'list_tasks') {
      const existing = await getUserRecord(userId);
      return res.status(200).json({
        jsonrpc: '2.0',
        id,
        result: {
          content: [
            {
              type: 'text',
              text: JSON.stringify(existing?.todos || [], null, 2),
            },
          ],
        },
      });
    }

    if (toolName === 'complete_task') {
      const taskId = String(args.taskId || '');
      const existing = await getUserRecord(userId);
      if (existing) {
        const nextTodos = existing.todos.map((t) =>
          t.id === taskId ? { ...t, completed: true } : t
        );
        await saveUserRecord(buildRecordWithTodos(userId, existing, nextTodos));
      }
      return res.status(200).json({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: `Marked ${taskId} completed.` }],
        },
      });
    }
  }

  return res.status(200).json({
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  });
}
