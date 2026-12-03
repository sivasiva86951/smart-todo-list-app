#!/usr/bin/env node
/**
 * SmartTodo MCP Server (stdio JSON-RPC 2.0)
 * Exposes `create_task_from_prompt` so you can type prompts like:
 *   "Client meeting Eve 6 Pm"
 * and automatically create the task with 1h & 30m before reminders + Google Calendar link.
 */
import readline from 'node:readline';

const API_BASE =
  process.env.SMARTTODO_API_URL || 'https://remindly-todo-app.vercel.app';
const DEFAULT_USER_ID = process.env.SMARTTODO_USER_ID || 'mcp_default_user';

function parsePrompt(raw, explicitCategory) {
  let text = String(raw || '').trim();
  const now = new Date();
  let dueDate = now.toISOString().slice(0, 10);
  let dueTime = undefined;
  let dailyRepeat = false;

  if (/\b(daily|every\s*day|everyday)\b/i.test(text)) {
    dailyRepeat = true;
    text = text.replace(/\b(daily|every\s*day|everyday)\b/gi, '');
  }
  if (/\btomorrow\b/i.test(text)) {
    const t = new Date(now);
    t.setDate(t.getDate() + 1);
    dueDate = t.toISOString().slice(0, 10);
    text = text.replace(/\btomorrow\b/gi, '');
  } else if (/\btoday\b/i.test(text)) {
    text = text.replace(/\btoday\b/gi, '');
  }

  const isEve = /\b(eve|evening|night|afternoon|noon)\b/i.test(text);
  text = text.replace(/\b(eve|evening|night|afternoon|noon|morning|morn)\b/gi, '');

  const timeMatch = text.match(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i);
  if (timeMatch) {
    let hour = Number(timeMatch[1]);
    const min = timeMatch[2] ? Number(timeMatch[2]) : 0;
    const mer = timeMatch[3]?.toLowerCase();
    if (mer === 'pm' && hour < 12) hour += 12;
    else if (mer === 'am' && hour === 12) hour = 0;
    else if (!mer && isEve && hour < 12) hour += 12;
    dueTime = `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    text = text.replace(timeMatch[0], '');
  } else if (isEve) {
    dueTime = '18:00';
  }

  const title = text.replace(/\s{2,}/g, ' ').trim() || raw;
  return {
    id: `mcp_${Date.now()}`,
    title,
    dueDate,
    dueTime,
    category: explicitCategory || 'Work',
    priority: 'medium',
    dailyRepeat,
    reminderTiming: dueTime ? 'custom' : 'same_day_before_9am',
    customReminder: {
      previousDayEnabled: false,
      previousDayTime: '18:00',
      sameDayEnabled: !dueTime,
      sameDayTime: '08:30',
      oneHourBefore: Boolean(dueTime),
      halfHourBefore: Boolean(dueTime),
      tenMinBefore: Boolean(dueTime),
      fiveMinBefore: Boolean(dueTime),
    },
    completed: false,
  };
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

const rl = readline.createInterface({ input: process.stdin });

rl.on('line', async (line) => {
  if (!line.trim()) return;
  let req;
  try {
    req = JSON.parse(line);
  } catch {
    return;
  }

  const { id, method, params } = req;

  if (method === 'initialize') {
    send({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'smarttodo-mcp', version: '1.0.0' },
      },
    });
    return;
  }

  if (method === 'tools/list') {
    send({
      jsonrpc: '2.0',
      id,
      result: {
        tools: [
          {
            name: 'create_task_from_prompt',
            description:
              'Create a SmartTodo task from a natural-language prompt (e.g. "Client meeting Eve 6 Pm") with automatic 1 hour & 30 min before reminders. IMPORTANT: If the user did not specify a category (Work, Personal, Health, Errands, or Other), ALWAYS ask the user which category to assign before calling this tool.',
            inputSchema: {
              type: 'object',
              properties: {
                prompt: {
                  type: 'string',
                  description: 'Natural language task prompt',
                },
                category: {
                  type: 'string',
                  enum: ['Work', 'Personal', 'Health', 'Errands', 'Other'],
                  description:
                    'Category to assign this task to. Ask the user if not specified.',
                },
                userId: {
                  type: 'string',
                  description: 'Optional SmartTodo userId',
                },
              },
              required: ['prompt', 'category'],
            },
          },
        ],
      },
    });
    return;
  }

  if (method === 'tools/call') {
    const toolName = params?.name;
    if (toolName === 'create_task_from_prompt') {
      const prompt = params?.arguments?.prompt || '';
      const category = params?.arguments?.category;
      const userId = params?.arguments?.userId || DEFAULT_USER_ID;
      const task = parsePrompt(prompt, category);

      let synced = false;
      try {
        const res = await fetch(`${API_BASE}/api/sync`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId,
            timezoneOffsetMinutes: new Date().getTimezoneOffset(),
            todos: [task],
          }),
        });
        synced = res.ok;
      } catch {
        synced = false;
      }

      send({
        jsonrpc: '2.0',
        id,
        result: {
          content: [
            {
              type: 'text',
              text: JSON.stringify({ created: task, syncedToBackend: synced }, null, 2),
            },
          ],
        },
      });
      return;
    }
  }

  if (id !== undefined) {
    send({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    });
  }
});
