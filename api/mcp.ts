import type { VercelRequest, VercelResponse } from '@vercel/node';
import { parseServerTaskPrompt } from './_lib/promptParser';
import { getUserRecord, saveUserRecord, UserSyncRecord } from './_lib/store';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method === 'GET') {
    return res.status(200).json({
      name: 'smarttodo-mcp',
      version: '1.0.0',
      transport: 'streamable-http',
      tools: ['create_task_from_prompt', 'list_tasks', 'complete_task'],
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
        serverInfo: { name: 'smarttodo-mcp', version: '1.0.0' },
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
            name: 'create_task_from_prompt',
            description:
              'Create a SmartTodo task from a natural-language prompt (e.g. "Client meeting Eve 6 Pm" or "Daily standup 9:30 AM") with 1h & 30m before reminders and daily recurrence. IMPORTANT: If the user did not specify a category (Work, Personal, Health, Errands, or Other), ALWAYS ask the user which category to assign before calling this tool.',
            inputSchema: {
              type: 'object',
              properties: {
                prompt: { type: 'string', description: 'Natural language task prompt' },
                category: {
                  type: 'string',
                  enum: ['Work', 'Personal', 'Health', 'Errands', 'Other'],
                  description: 'Category to assign this task to. Ask the user if not specified.',
                },
                userId: { type: 'string', description: 'SmartTodo Sync ID' },
              },
              required: ['prompt', 'category'],
            },
          },
          {
            name: 'list_tasks',
            description: 'List SmartTodo tasks for a given Sync ID.',
            inputSchema: {
              type: 'object',
              properties: {
                userId: { type: 'string', description: 'SmartTodo Sync ID' },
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
                userId: { type: 'string' },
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
    const userId = String(args.userId || 'default_user');

    if (toolName === 'create_task_from_prompt') {
      const prompt = String(args.prompt || '').trim();
      const category = args.category ? String(args.category) : undefined;
      const existing = await getUserRecord(userId);
      const newTask = parseServerTaskPrompt(
        prompt,
        existing?.timezoneOffsetMinutes ?? -330,
        category
      );

      const record: UserSyncRecord = {
        userId,
        timezoneOffsetMinutes: existing?.timezoneOffsetMinutes ?? -330,
        todos: [newTask, ...(existing?.todos || [])],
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
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(newTask, null, 2) }],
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
        existing.todos = existing.todos.map((t) =>
          t.id === taskId ? { ...t, completed: true } : t
        );
        existing.updatedAt = new Date().toISOString();
        await saveUserRecord(existing);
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
