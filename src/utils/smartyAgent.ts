import { Category, ReminderSettings, Todo } from '../types/todo';
import { formatDueDateLabel, formatTime12h, getTodayISO } from './dateUtils';
import { parseTaskPrompt } from './promptParser';

export type SmartyPage =
  | 'dashboard'
  | 'tasks'
  | 'calendar'
  | 'reminders'
  | 'analytics'
  | 'categories'
  | 'settings';

export type SmartyActionResult =
  | {
      type: 'ask_category';
      prompt: string;
      reply: string;
    }
  | {
      type: 'create_task';
      todoData: Omit<Todo, 'id' | 'createdAt' | 'completed'>;
      reply: string;
    }
  | {
      type: 'complete_task';
      todoId: string;
      reply: string;
    }
  | {
      type: 'delete_task';
      todoId: string;
      reply: string;
    }
  | {
      type: 'add_category';
      name: string;
      reply: string;
    }
  | {
      type: 'navigate';
      page: SmartyPage;
      reply: string;
    }
  | {
      type: 'theme';
      mode: 'light' | 'dark';
      reply: string;
    }
  | {
      type: 'reply_only';
      reply: string;
    };

export function runSmartyCommand(params: {
  input: string;
  todos: Todo[];
  categories: string[];
  settings: ReminderSettings;
  pendingPrompt?: string | null;
}): SmartyActionResult {
  const raw = params.input.trim();
  // Strip leading wake words if present
  const text = raw
    .replace(/^(hey|hi|hello|ok|okay)\s+smarty[,!\s]*/i, '')
    .trim();
  const lower = text.toLowerCase();

  if (!text) {
    return {
      type: 'reply_only',
      reply:
        "Hi! I'm Smarty. Tell me to add a task, mark one done, create a category, or open any page.",
    };
  }

  // 0. If Smarty previously asked which category to assign
  if (params.pendingPrompt) {
    const matchedCat = params.categories.find(
      (c) =>
        lower === c.toLowerCase() || lower.includes(c.toLowerCase())
    );
    const chosenCat: Category = matchedCat || text;
    const parsed = parseTaskPrompt(params.pendingPrompt, params.settings);
    const timeNote = parsed.dueTime
      ? ` at ${formatTime12h(parsed.dueTime)} (with 10m & 5m alerts)`
      : '';
    return {
      type: 'create_task',
      todoData: {
        title: parsed.title,
        dueDate: parsed.dueDate,
        dueTime: parsed.dueTime,
        priority: parsed.priority,
        category: chosenCat,
        dailyRepeat: parsed.dailyRepeat,
        reminderTiming: parsed.dueTime ? 'custom' : 'none',
        customReminder: parsed.dueTime ? parsed.customReminder : undefined,
      },
      reply: `Created "${parsed.title}" in ${chosenCat} for ${formatDueDateLabel(parsed.dueDate)}${timeNote}${parsed.dailyRepeat ? ' [Daily]' : ''}.`,
    };
  }

  // 1. Theme switch
  if (/\b(dark\s*mode|dark\s*theme)\b/i.test(lower)) {
    return {
      type: 'theme',
      mode: 'dark',
      reply: 'Switched SmartTodo to Dark Mode.',
    };
  }
  if (/\b(light\s*mode|light\s*theme)\b/i.test(lower)) {
    return {
      type: 'theme',
      mode: 'light',
      reply: 'Switched SmartTodo to Light Mode.',
    };
  }

  // 2. Navigation
  if (
    /^(open|go\s+to|show|navigate\s+to)\s+(dashboard|home|tasks|my\s+tasks|calendar|reminders|alerts|analytics|reports|categories|settings)\b/i.test(
      lower
    )
  ) {
    if (/\b(dashboard|home)\b/i.test(lower)) {
      return { type: 'navigate', page: 'dashboard', reply: 'Opening Dashboard.' };
    }
    if (/\b(tasks|my\s+tasks)\b/i.test(lower)) {
      return { type: 'navigate', page: 'tasks', reply: 'Opening My Tasks.' };
    }
    if (/\bcalendar\b/i.test(lower)) {
      return { type: 'navigate', page: 'calendar', reply: 'Opening Calendar.' };
    }
    if (/\b(reminders|alerts)\b/i.test(lower)) {
      return { type: 'navigate', page: 'reminders', reply: 'Opening Reminders.' };
    }
    if (/\b(analytics|reports)\b/i.test(lower)) {
      return { type: 'navigate', page: 'analytics', reply: 'Opening Analytics.' };
    }
    if (/\bcategories\b/i.test(lower)) {
      return { type: 'navigate', page: 'categories', reply: 'Opening Categories.' };
    }
    if (/\bsettings\b/i.test(lower)) {
      return { type: 'navigate', page: 'settings', reply: 'Opening Settings.' };
    }
  }

  // 3. Query / Summary
  if (
    /\b(what('s| is| are)\s+(my\s+)?tasks|how\s+many\s+tasks|tasks\s+today|pending\s+tasks|summary)\b/i.test(
      lower
    )
  ) {
    const today = getTodayISO();
    const todayActive = params.todos.filter(
      (t) => !t.completed && t.dueDate === today
    );
    const totalPending = params.todos.filter((t) => !t.completed).length;
    if (todayActive.length === 0) {
      return {
        type: 'reply_only',
        reply: `You have no active tasks due today (${totalPending} total pending).`,
      };
    }
    const list = todayActive
      .slice(0, 5)
      .map(
        (t) =>
          `• ${t.title}${t.dueTime ? ` (${formatTime12h(t.dueTime)})` : ''}`
      )
      .join('\n');
    return {
      type: 'reply_only',
      reply: `You have ${todayActive.length} task(s) today (${totalPending} total pending):\n${list}`,
    };
  }

  // 4. Add Category
  const addCatMatch = text.match(
    /^(?:add|create|make)\s+(?:a\s+)?(?:new\s+)?category\s+(?:called\s+|named\s+)?(.+)$/i
  );
  if (addCatMatch) {
    const name = addCatMatch[1].trim();
    return {
      type: 'add_category',
      name,
      reply: `Added new category "${name}".`,
    };
  }

  // 5. Complete Task
  const completeMatch = text.match(
    /^(?:mark|complete|finish|done)\s+(.+?)(?:\s+as\s+done|\s+completed)?$/i
  );
  if (completeMatch) {
    const target = completeMatch[1].replace(/\btask\b/gi, '').trim().toLowerCase();
    const found = params.todos.find(
      (t) => !t.completed && t.title.toLowerCase().includes(target)
    );
    if (found) {
      return {
        type: 'complete_task',
        todoId: found.id,
        reply: `Marked "${found.title}" as completed!`,
      };
    }
    return {
      type: 'reply_only',
      reply: `I couldn't find an active task matching "${completeMatch[1].trim()}".`,
    };
  }

  // 6. Delete Task
  const deleteMatch = text.match(/^(?:delete|remove)\s+(?:task\s+)?(.+)$/i);
  if (deleteMatch) {
    const target = deleteMatch[1].replace(/\btask\b/gi, '').trim().toLowerCase();
    const found = params.todos.find((t) =>
      t.title.toLowerCase().includes(target)
    );
    if (found) {
      return {
        type: 'delete_task',
        todoId: found.id,
        reply: `Deleted "${found.title}".`,
      };
    }
    return {
      type: 'reply_only',
      reply: `I couldn't find a task matching "${deleteMatch[1].trim()}".`,
    };
  }

  // 7. Create Task (default intent for natural-language prompts)
  const cleanPrompt = text.replace(
    /^(?:add|create|schedule|remind\s+me\s+(?:to)?|new\s+task)\s+/i,
    ''
  );
  const explicitCat = params.categories.find((c) =>
    new RegExp(`\\b${c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(
      cleanPrompt
    )
  );

  if (!explicitCat) {
    return {
      type: 'ask_category',
      prompt: cleanPrompt,
      reply: `Which category should I assign "${cleanPrompt}" to? (${params.categories.join(', ')})`,
    };
  }

  const promptWithoutCat = cleanPrompt
    .replace(
      new RegExp(
        `\\b(?:in|under|to|category)?\\s*${explicitCat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`,
        'gi'
      ),
      ''
    )
    .trim();

  const parsed = parseTaskPrompt(promptWithoutCat || cleanPrompt, params.settings);
  const timeNote = parsed.dueTime
    ? ` at ${formatTime12h(parsed.dueTime)} (10m & 5m alerts)`
    : '';

  return {
    type: 'create_task',
    todoData: {
      title: parsed.title,
      dueDate: parsed.dueDate,
      dueTime: parsed.dueTime,
      priority: parsed.priority,
      category: explicitCat,
      dailyRepeat: parsed.dailyRepeat,
      reminderTiming: parsed.dueTime ? 'custom' : 'none',
      customReminder: parsed.dueTime ? parsed.customReminder : undefined,
    },
    reply: `Created "${parsed.title}" in ${explicitCat} for ${formatDueDateLabel(parsed.dueDate)}${timeNote}${parsed.dailyRepeat ? ' [Daily]' : ''}.`,
  };
}
