import { Category, CustomReminderConfig, ReminderSettings, Todo } from '../types/todo';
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
      type: 'update_task';
      todoId: string;
      patch: Partial<Todo>;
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
      clearPending?: boolean;
      reply: string;
    };

function extractMinutesList(text: string): number[] {
  const matches = [...text.matchAll(/\b(\d{1,3})\s*(?:min|mins|minute|minutes|m)\b/gi)];
  return matches.map((m) => Number(m[1])).filter((n) => n > 0 && n <= 1440);
}

function isConversationalOrSmallTalk(lower: string): boolean {
  const cleaned = lower
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const smallTalkTokens = new Set([
    'hi', 'hello', 'hey', 'ok', 'okay', 'k', 'kk', 'thanks', 'thank', 'you',
    'smarty', 'cool', 'great', 'nice', 'awesome', 'good', 'morning', 'afternoon',
    'evening', 'night', 'bye', 'goodbye', 'got', 'it', 'alright', 'sure', 'yes',
    'no', 'nope', 'yeah', 'yep', 'fine', 'perfect', 'done', 'welcome', 'cheers',
    'much', 'so', 'very', 'please', 'pls', 'bro', 'dude', 'buddy', 'friend',
    'how', 'are', 'doing', 'whats', 'up',
  ]);
  const words = cleaned.split(' ').filter(Boolean);
  if (words.length === 0) return true;
  if (words.every((w) => smallTalkTokens.has(w))) return true;
  if (/\b(thank\s*you|thanks\s+a\s+lot|got\s+it|sounds\s+good|all\s+good|no\s+problem|you\s+are\s+awesome)\b/i.test(cleaned)) {
    return true;
  }
  return false;
}

function hasExplicitTaskIntent(text: string): boolean {
  if (/\b(add|create|schedule|remind|new\s+task|todo|to-do)\b/i.test(text)) {
    return true;
  }
  if (/\b(today|tomorrow|daily|every\s*day|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(text)) {
    return true;
  }
  if (/\b\d{1,2}(:\d{2})?\s*(am|pm)\b/i.test(text)) {
    return true;
  }
  if (/\b(meeting|call|standup|appointment|doctor|dentist|gym|workout|pay|submit|buy|email|review|drink\s+water)\b/i.test(text)) {
    return true;
  }
  return false;
}

export function runSmartyCommand(params: {
  input: string;
  todos: Todo[];
  categories: string[];
  settings: ReminderSettings;
  pendingPrompt?: string | null;
  lastTaskId?: string | null;
}): SmartyActionResult {
  const raw = params.input.trim();
  const text = raw
    .replace(/^(hey|hi|hello|ok|okay)\s+smarty[,!\s]*/i, '')
    .trim();
  const lower = text.toLowerCase();

  if (!text) {
    return {
      type: 'reply_only',
      reply:
        "Hi! I'm Smarty. Tell me to add a task, update a reminder, mark one done, or open any page.",
    };
  }

  // 1. Cancellation / Correction
  if (
    /\b(not\s+a\s+task|isn't\s+a\s+task|cancel|never\s*mind|forget\s+it|stop)\b/i.test(
      lower
    )
  ) {
    const mins = extractMinutesList(text);
    const targetTask =
      params.todos.find((t) => t.id === params.lastTaskId) || params.todos[0];

    if (mins.length > 0 && targetTask) {
      const nextCustom: CustomReminderConfig = {
        previousDayEnabled: false,
        previousDayTime: params.settings.previousDayTime,
        sameDayEnabled: false,
        sameDayTime: params.settings.sameDayMorningTime,
        tenMinBefore: mins.includes(10),
        fiveMinBefore: mins.includes(5),
        halfHourBefore: mins.includes(30),
        oneHourBefore: mins.includes(60),
        customMinutesBefore: mins.find((m) => ![5, 10, 30, 60].includes(m)),
      };
      return {
        type: 'update_task',
        todoId: targetTask.id,
        patch: { reminderTiming: 'custom', customReminder: nextCustom },
        reply: `Got it! Updated "${targetTask.title}" to remind you ${mins.join(' & ')} minutes before.`,
      };
    }

    return {
      type: 'reply_only',
      clearPending: true,
      reply: 'Got it, cancelled! How else can I help?',
    };
  }

  if (/^(undo|undo\s+that|remove\s+last)$/i.test(lower)) {
    const target =
      params.todos.find((t) => t.id === params.lastTaskId) || params.todos[0];
    if (target) {
      return {
        type: 'delete_task',
        todoId: target.id,
        reply: `Undone — removed "${target.title}".`,
      };
    }
  }

  // 2. Multi-word Small Talk / Acknowledgements ("okay thank you", "got it", etc.)
  if (isConversationalOrSmallTalk(lower)) {
    return {
      type: 'reply_only',
      clearPending: true,
      reply:
        "You're welcome! Anytime you need to add a task, change a reminder, or check today's schedule, just say \"Hey Smarty\".",
    };
  }

  // 3. Pending Category Selection
  if (params.pendingPrompt) {
    const matchedCat = params.categories.find(
      (c) => lower === c.toLowerCase() || lower.includes(c.toLowerCase())
    );
    if (matchedCat || text.split(/\s+/).length <= 2) {
      const chosenCat: Category = matchedCat || text;
      const parsed = parseTaskPrompt(params.pendingPrompt, params.settings);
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
          category: chosenCat,
          dailyRepeat: parsed.dailyRepeat,
          reminderTiming: parsed.dueTime ? 'custom' : 'none',
          customReminder: parsed.dueTime ? parsed.customReminder : undefined,
        },
        reply: `Created "${parsed.title}" in ${chosenCat} for ${formatDueDateLabel(parsed.dueDate)}${timeNote}${parsed.dailyRepeat ? ' [Daily]' : ''}.`,
      };
    }
  }

  // 4. Update Reminder on Last Task
  const minsInText = extractMinutesList(text);
  const isReminderUpdate =
    minsInText.length > 0 &&
    /\b(remind|alert|before|notification|notify)\b/i.test(lower) &&
    !/\b(add|create|new\s+task|schedule)\b/i.test(lower);

  if (isReminderUpdate) {
    const targetTask =
      params.todos.find((t) => t.id === params.lastTaskId) || params.todos[0];
    if (targetTask) {
      const nextCustom: CustomReminderConfig = {
        previousDayEnabled: false,
        previousDayTime: params.settings.previousDayTime,
        sameDayEnabled: false,
        sameDayTime: params.settings.sameDayMorningTime,
        tenMinBefore: minsInText.includes(10),
        fiveMinBefore: minsInText.includes(5),
        halfHourBefore: minsInText.includes(30),
        oneHourBefore: minsInText.includes(60),
        customMinutesBefore: minsInText.find(
          (m) => ![5, 10, 30, 60].includes(m)
        ),
      };
      return {
        type: 'update_task',
        todoId: targetTask.id,
        patch: { reminderTiming: 'custom', customReminder: nextCustom },
        reply: `Updated "${targetTask.title}" to alert you ${minsInText.join(' & ')} minutes before.`,
      };
    }
  }

  // 5. Theme switch
  if (/\b(dark\s*mode|dark\s*theme)\b/i.test(lower)) {
    return { type: 'theme', mode: 'dark', reply: 'Switched to Dark Mode.' };
  }
  if (/\b(light\s*mode|light\s*theme)\b/i.test(lower)) {
    return { type: 'theme', mode: 'light', reply: 'Switched to Light Mode.' };
  }

  // 6. Navigation
  if (
    /^(open|go\s+to|show|navigate\s+to)\s+(dashboard|home|tasks|my\s+tasks|calendar|reminders|alerts|analytics|reports|categories|settings)\b/i.test(
      lower
    )
  ) {
    if (/\b(dashboard|home)\b/i.test(lower))
      return { type: 'navigate', page: 'dashboard', reply: 'Opening Dashboard.' };
    if (/\b(tasks|my\s+tasks)\b/i.test(lower))
      return { type: 'navigate', page: 'tasks', reply: 'Opening My Tasks.' };
    if (/\bcalendar\b/i.test(lower))
      return { type: 'navigate', page: 'calendar', reply: 'Opening Calendar.' };
    if (/\b(reminders|alerts)\b/i.test(lower))
      return { type: 'navigate', page: 'reminders', reply: 'Opening Reminders.' };
    if (/\b(analytics|reports)\b/i.test(lower))
      return { type: 'navigate', page: 'analytics', reply: 'Opening Analytics.' };
    if (/\bcategories\b/i.test(lower))
      return { type: 'navigate', page: 'categories', reply: 'Opening Categories.' };
    if (/\bsettings\b/i.test(lower))
      return { type: 'navigate', page: 'settings', reply: 'Opening Settings.' };
  }

  // 7. Query / Summary
  if (
    /\b(what('s| is| are)\s+(my\s+)?tasks|how\s+many\s+tasks|tasks\s+today|pending\s+tasks|summary|show\s+tasks)\b/i.test(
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

  // 8. Add Category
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

  // 9. Complete Task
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

  // 10. Delete Task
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

  // 11. Guard: If there's no task/action cue at all, respond conversationally instead of forcing a task!
  if (!hasExplicitTaskIntent(text)) {
    return {
      type: 'reply_only',
      reply: `I heard "${text}". If you'd like to save that as a task, say "Add task ${text}" — or ask me to open a page or check today's tasks!`,
    };
  }

  // 12. Create Task
  const cleanPrompt = text
    .replace(
      /^(?:add|create|schedule|remind\s+me\s+(?:to)?|new\s+task|i\s+have\s+(?:a|an)?|i\s+am\s+|please\s+)/gi,
      ''
    )
    .trim();

  const explicitCat = params.categories.find((c) =>
    new RegExp(`\\b${c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(
      cleanPrompt
    )
  );

  if (!explicitCat) {
    return {
      type: 'ask_category',
      prompt: cleanPrompt,
      reply: `Which category should I assign "${cleanPrompt}" to?`,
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
