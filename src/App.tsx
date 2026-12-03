import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Category,
  NotificationChannels,
  Priority,
  ReminderSettings,
  Todo,
} from './types/todo';
import {
  formatDueDateLabel,
  formatTime12h,
  getGoogleCalendarUrl,
  getReminderBadgeText,
  getReminderSlotsForTodo,
  getTodayISO,
  isOverdue,
  toLocalISODate,
} from './utils/dateUtils';
import { parseTaskPrompt } from './utils/promptParser';
import {
  AuthSession,
  clearSession,
  getOrCreateUserId,
  loadCategories,
  loadChannels,
  loadSession,
  loadSettings,
  loadTheme,
  loadTodos,
  saveCategories,
  saveChannels,
  saveSession,
  saveSettings,
  saveTheme,
  saveTodos,
  saveUserId,
} from './utils/storage';
import { syncWithBackend } from './utils/pushClient';
import { highlightTaskInGoogleCalendar } from './utils/googleCalendar';
import { useReminders } from './hooks/useReminders';
import { TaskModal } from './components/TaskModal';
import { NotificationDrawer } from './components/NotificationDrawer';
import { SmartyMessage, SmartyModal } from './components/SmartyModal';
import { AuthModal } from './components/AuthModal';
import { runSmartyCommand } from './utils/smartyAgent';
import { playReminderChime } from './utils/sound';
import {
  AnalyticsView,
  CalendarView,
  CategoriesView,
  RemindersView,
  SettingsView,
} from './components/SmartViews';

type PageRoute =
  | 'dashboard'
  | 'tasks'
  | 'calendar'
  | 'reminders'
  | 'analytics'
  | 'categories'
  | 'settings';

export function App() {
  const [todos, setTodos] = useState<Todo[]>(() => loadTodos());
  const [settings, setSettings] = useState<ReminderSettings>(() =>
    loadSettings()
  );
  const [channels, setChannels] = useState<NotificationChannels>(() =>
    loadChannels()
  );
  const [pushSubscription, setPushSubscription] =
    useState<PushSubscription | null>(null);
  const [session, setSession] = useState<AuthSession | null>(() => loadSession());
  const [avatarError, setAvatarError] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authPromptMessage, setAuthPromptMessage] = useState<string | null>(null);
  const [userId, setUserId] = useState<string>(() => {
    const s = loadSession();
    return s ? s.email : getOrCreateUserId();
  });
  const [categories, setCategories] = useState<string[]>(() => loadCategories());
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadTheme());

  const [page, setPage] = useState<PageRoute>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<'All' | Category>(
    'All'
  );

  // Dashboard state
  const [dashFilter, setDashFilter] = useState<'all' | 'pending' | 'overdue'>(
    'all'
  );
  const [showAllDashTasks, setShowAllDashTasks] = useState(false);
  const [showAllMasterTasks, setShowAllMasterTasks] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickPriority, setQuickPriority] = useState<Priority>('medium');
  const [quickCategory, setQuickCategory] = useState<Category>('Work');
  const [quickReminder, setQuickReminder] = useState<
    'before_start' | 'custom_minutes' | 'none'
  >('before_start');
  const [quickCustomMinutes, setQuickCustomMinutes] = useState<number>(15);

  // My Tasks state
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | Priority>('all');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'pending' | 'completed'
  >('all');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(
    () => loadTodos()[0]?.id ?? null
  );

  // Modals & Toast
  const [isTaskModalOpen, setIsTaskModalOpenRaw] = useState(false);
  const [editingTodo, setEditingTodo] = useState<Todo | null>(null);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastCalendarUrl, setToastCalendarUrl] = useState<string | null>(null);

  // Smarty AI Agent state
  const [isSmartyOpen, setIsSmartyOpen] = useState(false);
  const [smartyMessages, setSmartyMessages] = useState<SmartyMessage[]>([
    {
      id: 'welcome',
      sender: 'smarty',
      text: 'Hi! I am Smarty. Say "Hey Smarty" or tell me what to do (add tasks, mark done, add categories, or open any page).',
    },
  ]);
  const [smartyPendingPrompt, setSmartyPendingPrompt] = useState<string | null>(
    null
  );
  const [smartyLastTaskId, setSmartyLastTaskId] = useState<string | null>(null);
  const [wakeWordEnabled, setWakeWordEnabled] = useState(false);
  const [voiceReplyEnabled, setVoiceReplyEnabled] = useState(true);
  const [isListeningCommand, setIsListeningCommand] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [micError, setMicError] = useState<string | null>(null);

  const speechRecClass =
    typeof window !== 'undefined'
      ? (window as unknown as Record<string, unknown>).SpeechRecognition ||
        (window as unknown as Record<string, unknown>).webkitSpeechRecognition
      : null;
  const speechSupported = Boolean(speechRecClass);
  const activeRecRef = useRef<{ stop: () => void } | null>(null);
  const awaitingVoiceCmdRef = useRef(false);

  const showToast = (msg: string, calendarUrl?: string) => {
    setToastMsg(msg);
    setToastCalendarUrl(calendarUrl || null);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
      setToastCalendarUrl((prev) => (calendarUrl && prev === calendarUrl ? null : prev));
    }, 5000);
  };

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    saveTheme(theme);
  }, [theme]);

  const handleUpdateTodos = (updater: (prev: Todo[]) => Todo[]) => {
    setTodos((prev) => {
      const next = updater(prev);
      saveTodos(next);
      return next;
    });
  };

  const handleUpdateSettings = (next: ReminderSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const handleUpdateChannels = (next: NotificationChannels) => {
    setChannels(next);
    saveChannels(next);
  };

  // Verify stored session with backend expiry on startup
  useEffect(() => {
    if (!session) return;
    fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'verify', token: session.token }),
    })
      .then(async (res) => {
        if (!res.ok) {
          clearSession();
          setSession(null);
          showToast('Session expired — please sign in again');
        } else {
          const data = (await res.json()) as { session?: AuthSession };
          if (data.session) {
            setSession(data.session);
            saveSession(data.session);
            setUserId(data.session.email);
            saveUserId(data.session.email);
          }
        }
      })
      .catch(() => {
        // Offline: keep local session until next online check
      });
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      syncWithBackend({
        userId,
        todos,
        categories,
        settings,
        channels,
        pushSubscription,
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [userId, todos, categories, settings, channels, pushSubscription]);

  // Pull tasks & categories created on other devices or by AI platforms
  useEffect(() => {
    let cancelled = false;
    const pullRemoteTasks = async () => {
      try {
        const res = await fetch(
          `/api/tasks?userId=${encodeURIComponent(userId)}`
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          todos?: Todo[];
          categories?: string[];
        };
        if (cancelled) return;
        if (Array.isArray(data.categories) && data.categories.length > 0) {
          setCategories((prev) => {
            const merged = Array.from(new Set([...prev, ...data.categories!]));
            if (merged.length !== prev.length) saveCategories(merged);
            return merged;
          });
        }
        if (!Array.isArray(data.todos) || data.todos.length === 0) return;
        setTodos((prev) => {
          const existingIds = new Set(prev.map((t) => t.id));
          const incoming = data.todos!.filter((t) => !existingIds.has(t.id));
          if (incoming.length === 0) return prev;
          const merged = [...incoming, ...prev];
          saveTodos(merged);
          return merged;
        });
      } catch {
        // Ignore network errors
      }
    };
    void pullRemoteTasks();
    const interval = window.setInterval(pullRemoteTasks, 20000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [userId]);

  const {
    activeReminders,
    latestToast,
    clearToast,
    dismissReminder,
    dismissAll,
    permissionState,
    requestNotificationPermission,
    sendTestNotification,
  } = useReminders(todos, settings, handleUpdateSettings);

  const todayISO = getTodayISO();

  const triggerGoogleCalendarHighlight = async (
    todo: Todo,
    baseMessage: string
  ) => {
    const res = await highlightTaskInGoogleCalendar(todo);
    if (res.syncedViaApi) {
      showToast(`${baseMessage} • Highlighted on Google Calendar!`);
    } else {
      showToast(baseMessage, res.calendarUrl);
    }
  };

  const requireAuth = useCallback(
    (action?: string): boolean => {
      if (session) return true;
      setAuthPromptMessage(
        action
          ? `Please sign in to ${action} and sync across your devices.`
          : 'Please sign in to create, edit, or delete tasks.'
      );
      setIsAuthModalOpen(true);
      return false;
    },
    [session]
  );

  const setIsTaskModalOpen = useCallback(
    (open: boolean) => {
      if (open && !requireAuth('create or edit tasks')) return;
      setIsTaskModalOpenRaw(open);
    },
    [requireAuth]
  );

  const handleSaveTask = (
    data: Omit<Todo, 'id' | 'createdAt' | 'completed'>
  ) => {
    if (!requireAuth(editingTodo ? 'update tasks' : 'create tasks')) return;
    if (editingTodo) {
      handleUpdateTodos((prev) =>
        prev.map((t) => (t.id === editingTodo.id ? { ...t, ...data } : t))
      );
      setEditingTodo(null);
      showToast('Task updated');
    } else {
      const id =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `todo_${Date.now()}`;
      const newTodo: Todo = {
        ...data,
        id,
        completed: false,
        createdAt: new Date().toISOString(),
      };
      handleUpdateTodos((prev) => [newTodo, ...prev]);
      setSelectedTaskId(id);
      void triggerGoogleCalendarHighlight(newTodo, 'Task created');
    }
  };

  const parsedPromptPreview = useMemo(() => {
    if (!quickTitle.trim()) return null;
    return parseTaskPrompt(quickTitle, settings);
  }, [quickTitle, settings]);

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    if (!requireAuth('add tasks')) return;
    const parsed = parseTaskPrompt(quickTitle, settings);
    const id =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `todo_${Date.now()}`;

    const newTodo: Todo = {
      id,
      title: parsed.title,
      dueDate: parsed.dueDate,
      dueTime: parsed.dueTime,
      priority: quickPriority !== 'medium' ? quickPriority : parsed.priority,
      category:
        selectedCategory === 'All' ? quickCategory : selectedCategory,
      dailyRepeat: parsed.dailyRepeat,
      reminderTiming: quickReminder === 'none' ? 'none' : 'custom',
      customReminder:
        quickReminder === 'none'
          ? undefined
          : {
              previousDayEnabled: false,
              previousDayTime: settings.previousDayTime,
              sameDayEnabled: false,
              sameDayTime: settings.sameDayMorningTime,
              oneHourBefore: false,
              halfHourBefore: false,
              tenMinBefore: true,
              fiveMinBefore: true,
              customMinutesBefore:
                quickReminder === 'custom_minutes' && quickCustomMinutes > 0
                  ? quickCustomMinutes
                  : undefined,
            },
      completed: false,
      createdAt: new Date().toISOString(),
    };
    handleUpdateTodos((prev) => [newTodo, ...prev]);
    setSelectedTaskId(id);
    setQuickTitle('');
    void triggerGoogleCalendarHighlight(
      newTodo,
      parsed.dueTime
        ? `Scheduled "${parsed.title}" (${formatTime12h(parsed.dueTime)}) with 10m & 5m alerts`
        : 'Task added'
    );
  };

  const handleToggleTodo = (id: string) => {
    if (!requireAuth('update task status')) return;
    handleUpdateTodos((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const nextDone = !t.completed;
        showToast(nextDone ? 'Task completed — reminders paused' : 'Task reopened');
        return {
          ...t,
          completed: nextDone,
          completedAt: nextDone ? new Date().toISOString() : undefined,
        };
      })
    );
  };

  const handleChangeTaskCategory = (id: string, nextCategory: Category) => {
    if (!requireAuth('change task category')) return;
    handleUpdateTodos((prev) =>
      prev.map((t) => (t.id === id ? { ...t, category: nextCategory } : t))
    );
    showToast(`Moved to ${nextCategory}`);
  };

  const handleDeleteTodo = (id: string) => {
    if (!requireAuth('delete tasks')) return;
    handleUpdateTodos((prev) => prev.filter((t) => t.id !== id));
    if (selectedTaskId === id) setSelectedTaskId(null);
    showToast('Task deleted');
  };

  const handleAddCategory = useCallback(
    (name: string) => {
      if (!requireAuth('add categories')) return;
      const clean = name.trim();
      if (!clean) return;
      setCategories((prev) => {
        if (prev.some((c) => c.toLowerCase() === clean.toLowerCase())) {
          showToast(`"${clean}" already exists`);
          return prev;
        }
        const next = [...prev, clean];
        saveCategories(next);
        showToast(`Added category "${clean}"`);
        return next;
      });
    },
    [requireAuth]
  );

  const handleDeleteCategory = useCallback(
    (name: string) => {
      if (!requireAuth('delete categories')) return;
      setCategories((prev) => {
        if (prev.length <= 1) return prev;
        const next = prev.filter((c) => c !== name);
        saveCategories(next);
        return next;
      });
      if (selectedCategory === name) setSelectedCategory('All');
      showToast(`Removed category "${name}"`);
    },
    [selectedCategory, requireAuth]
  );

  const speakSmarty = useCallback(
    (text: string) => {
      if (!voiceReplyEnabled || typeof window === 'undefined' || !('speechSynthesis' in window))
        return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text.replace(/\n/g, '. '));
        utter.rate = 1.05;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore speech synthesis errors
      }
    },
    [voiceReplyEnabled]
  );

  const handleSmartyCommand = useCallback(
    async (rawText: string) => {
      const userMsg: SmartyMessage = {
        id: `u_${Date.now()}`,
        sender: 'user',
        text: rawText,
      };
      setSmartyMessages((prev) => [...prev, userMsg]);

      let action = runSmartyCommand({
        input: rawText,
        todos,
        categories,
        settings,
        pendingPrompt: smartyPendingPrompt,
        lastTaskId: smartyLastTaskId,
      });

      // Optionally use LLM backend (/api/smarty-chat) when GEMINI_API_KEY or OPENAI_API_KEY is configured
      if (!smartyPendingPrompt) {
        try {
          const llmRes = await fetch('/api/smarty-chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              input: rawText,
              categories,
              todos: todos.slice(0, 8),
              history: smartyMessages.slice(-6),
            }),
          });
          if (llmRes.ok) {
            const data = (await llmRes.json()) as {
              useLocalFallback?: boolean;
              action?: {
                type: string;
                reply?: string;
                prompt?: string;
                title?: string;
                dueDate?: string;
                dueTime?: string | null;
                category?: string;
                dailyRepeat?: boolean;
                tenMinBefore?: boolean;
                fiveMinBefore?: boolean;
                todoId?: string;
                name?: string;
                page?: string;
                mode?: 'light' | 'dark';
              };
            };
            const a = data.action;
            if (a && a.type && a.reply) {
              if (a.type === 'reply_only') {
                action = { type: 'reply_only', clearPending: true, reply: a.reply };
              } else if (a.type === 'ask_category' && a.prompt) {
                action = { type: 'ask_category', prompt: a.prompt, reply: a.reply };
              } else if (a.type === 'create_task' && a.title) {
                action = {
                  type: 'create_task',
                  todoData: {
                    title: a.title,
                    dueDate: a.dueDate || todayISO,
                    dueTime: a.dueTime || undefined,
                    priority: 'medium',
                    category: a.category || categories[0] || 'Work',
                    dailyRepeat: Boolean(a.dailyRepeat),
                    reminderTiming: a.dueTime ? 'custom' : 'none',
                    customReminder: a.dueTime
                      ? {
                          previousDayEnabled: false,
                          previousDayTime: settings.previousDayTime,
                          sameDayEnabled: false,
                          sameDayTime: settings.sameDayMorningTime,
                          tenMinBefore: a.tenMinBefore ?? true,
                          fiveMinBefore: a.fiveMinBefore ?? true,
                        }
                      : undefined,
                  },
                  reply: a.reply,
                };
              } else if (a.type === 'navigate' && a.page) {
                action = {
                  type: 'navigate',
                  page: a.page as 'dashboard' | 'tasks' | 'calendar' | 'reminders' | 'analytics' | 'categories' | 'settings',
                  reply: a.reply,
                };
              } else if (a.type === 'add_category' && a.name) {
                action = { type: 'add_category', name: a.name, reply: a.reply };
              } else if (a.type === 'complete_task' && a.todoId) {
                action = { type: 'complete_task', todoId: a.todoId, reply: a.reply };
              } else if (a.type === 'delete_task' && a.todoId) {
                action = { type: 'delete_task', todoId: a.todoId, reply: a.reply };
              } else if (a.type === 'theme' && a.mode) {
                action = { type: 'theme', mode: a.mode, reply: a.reply };
              }
            }
          }
        } catch {
          // Instant local fallback already computed
        }
      }

      if (action.type === 'ask_category') {
        setSmartyPendingPrompt(action.prompt);
      } else {
        setSmartyPendingPrompt(null);
      }

      if (
        (action.type === 'create_task' ||
          action.type === 'update_task' ||
          action.type === 'complete_task' ||
          action.type === 'delete_task' ||
          action.type === 'add_category') &&
        !requireAuth('manage tasks with Smarty')
      ) {
        const authReply =
          'Please sign in first so I can save and sync your tasks across your devices.';
        setSmartyMessages((prev) => [
          ...prev,
          { id: `s_${Date.now() + 1}`, sender: 'smarty', text: authReply },
        ]);
        speakSmarty(authReply);
        return;
      }

      if (action.type === 'create_task') {
        const id =
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `todo_${Date.now()}`;
        const newTodo: Todo = {
          ...action.todoData,
          id,
          completed: false,
          createdAt: new Date().toISOString(),
        };
        handleUpdateTodos((prev) => [newTodo, ...prev]);
        setSelectedTaskId(id);
        setSmartyLastTaskId(id);
      } else if (action.type === 'update_task') {
        handleUpdateTodos((prev) =>
          prev.map((t) =>
            t.id === action.todoId ? { ...t, ...action.patch } : t
          )
        );
        setSmartyLastTaskId(action.todoId);
      } else if (action.type === 'complete_task') {
        handleToggleTodo(action.todoId);
      } else if (action.type === 'delete_task') {
        handleDeleteTodo(action.todoId);
      } else if (action.type === 'add_category') {
        handleAddCategory(action.name);
      } else if (action.type === 'navigate') {
        setPage(action.page);
        window.setTimeout(() => setIsSmartyOpen(false), 350);
      } else if (action.type === 'theme') {
        setTheme(action.mode);
      }

      const botMsg: SmartyMessage = {
        id: `s_${Date.now() + 1}`,
        sender: 'smarty',
        text: action.reply,
        categoryChoices:
          action.type === 'ask_category' ? categories : undefined,
      };

      setSmartyMessages((prev) => [...prev, botMsg]);
      speakSmarty(action.reply);
    },
    [
      todos,
      categories,
      settings,
      smartyPendingPrompt,
      smartyLastTaskId,
      smartyMessages,
      todayISO,
      speakSmarty,
      handleAddCategory,
      requireAuth,
    ]
  );

  const startVoiceCommand = useCallback(() => {
    if (!speechRecClass) return;
    setMicError(null);
    setLiveTranscript('');
    try {
      activeRecRef.current?.stop();
    } catch {
      // Ignore
    }
    try {
      const Rec = speechRecClass as new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onstart: (() => void) | null;
        onend: (() => void) | null;
        onerror: ((ev: { error?: string }) => void) | null;
        onresult: ((ev: { results: ArrayLike<{ isFinal?: boolean } & ArrayLike<{ transcript: string }>> }) => void) | null;
        start: () => void;
        stop: () => void;
      };
      const rec = new Rec();
      rec.lang = 'en-US';
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      activeRecRef.current = rec;

      rec.onstart = () => setIsListeningCommand(true);
      rec.onerror = (ev) => {
        setIsListeningCommand(false);
        if (ev.error && ev.error !== 'aborted') {
          setMicError(`Mic error: ${ev.error}. Please allow microphone access.`);
        }
      };
      rec.onend = () => setIsListeningCommand(false);
      rec.onresult = (ev) => {
        const last = ev.results[ev.results.length - 1];
        const transcript = last?.[0]?.transcript || '';
        setLiveTranscript(transcript);
        if (last?.isFinal && transcript.trim()) {
          setLiveTranscript('');
          handleSmartyCommand(transcript.trim());
        }
      };
      rec.start();
    } catch {
      setIsListeningCommand(false);
      setMicError('Could not start microphone.');
    }
  }, [speechRecClass, handleSmartyCommand]);

  // Single unified continuous wake-word listener for "Hey Smarty" / "Hi Smarty"
  useEffect(() => {
    if (!wakeWordEnabled || !speechRecClass || isListeningCommand) return;
    let stopped = false;
    const Rec = speechRecClass as new () => {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: ((ev: { results: ArrayLike<{ isFinal?: boolean } & ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: ((ev: { error?: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    const rec = new Rec();
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    activeRecRef.current = rec;

    rec.onresult = (ev) => {
      const last = ev.results[ev.results.length - 1];
      const transcript = (last?.[0]?.transcript || '').trim();
      if (!transcript) return;

      if (isSmartyOpen) {
        setLiveTranscript(transcript);
      }

      if (!last?.isFinal) return;
      setLiveTranscript('');

      const wakeMatch = transcript.match(/\b(hey|hi|hello|ok)\s+smarty\b(.*)$/i);
      if (wakeMatch) {
        playReminderChime();
        setIsSmartyOpen(true);
        const trailing = (wakeMatch[2] || '').trim();
        if (trailing.length > 2) {
          awaitingVoiceCmdRef.current = false;
          handleSmartyCommand(trailing);
        } else {
          awaitingVoiceCmdRef.current = true;
          setIsListeningCommand(true);
          speakSmarty("Hi! I'm Smarty. What should I do?");
        }
        return;
      }

      if (awaitingVoiceCmdRef.current || isSmartyOpen) {
        awaitingVoiceCmdRef.current = false;
        setIsListeningCommand(false);
        handleSmartyCommand(transcript);
      }
    };

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setMicError('Microphone permission denied.');
        setWakeWordEnabled(false);
      }
    };

    rec.onend = () => {
      if (!stopped && wakeWordEnabled && !isListeningCommand) {
        window.setTimeout(() => {
          if (!stopped) {
            try {
              rec.start();
            } catch {
              // Ignore
            }
          }
        }, 250);
      }
    };

    try {
      rec.start();
    } catch {
      // Ignore
    }

    return () => {
      stopped = true;
      try {
        rec.stop();
      } catch {
        // Ignore
      }
    };
  }, [
    wakeWordEnabled,
    speechRecClass,
    isListeningCommand,
    isSmartyOpen,
    handleSmartyCommand,
    speakSmarty,
  ]);

  // KPIs
  const kpis = useMemo(() => {
    const todayTasks = todos.filter((t) => t.dueDate === todayISO);
    const pending = todos.filter((t) => !t.completed);
    const completed = todos.filter((t) => t.completed);
    const overdue = todos.filter((t) => isOverdue(t));
    const rate =
      todos.length === 0
        ? 0
        : Math.round((completed.length / todos.length) * 100);
    return {
      todayTotal: todayTasks.length,
      todayRemaining: todayTasks.filter((t) => !t.completed).length,
      pendingCount: pending.length,
      completedCount: completed.length,
      overdueCount: overdue.length,
      rate,
    };
  }, [todos, todayISO]);

  // Weekly Chart Data (Mon..Sun of current week)
  const weeklyBars = useMemo(() => {
    const now = new Date();
    const mondayOffset = (now.getDay() + 6) % 7;
    const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    return labels.map((label, i) => {
      const d = new Date(now);
      d.setDate(now.getDate() - mondayOffset + i);
      const iso = toLocalISODate(d);
      const dayTodos = todos.filter((t) => t.dueDate === iso);
      const done = dayTodos.filter((t) => t.completed).length;
      const pct =
        dayTodos.length === 0
          ? 20
          : Math.max(20, Math.round((done / dayTodos.length) * 100));
      return {
        label,
        iso,
        isToday: iso === todayISO,
        isPast: iso < todayISO,
        pct,
      };
    });
  }, [todos, todayISO]);

  const dashboardFilteredTasks = useMemo(() => {
    return todos.filter((t) => {
      if (dashFilter === 'pending') return !t.completed;
      if (dashFilter === 'overdue') return isOverdue(t);
      return t.dueDate === todayISO || isOverdue(t) || !t.completed;
    });
  }, [todos, dashFilter, todayISO]);

  const dashboardTasks = useMemo(() => {
    return showAllDashTasks
      ? dashboardFilteredTasks
      : dashboardFilteredTasks.slice(0, 5);
  }, [dashboardFilteredTasks, showAllDashTasks]);

  const upcomingReminderSlots = useMemo(() => {
    return todos
      .filter((t) => !t.completed && t.reminderTiming !== 'none')
      .flatMap((t) =>
        getReminderSlotsForTodo(t, settings).map((slot) => ({ todo: t, slot }))
      )
      .sort((a, b) => a.slot.triggerAt.getTime() - b.slot.triggerAt.getTime())
      .slice(0, 4);
  }, [todos, settings]);

  const filteredMasterTasks = useMemo(() => {
    return todos
      .filter((t) =>
        selectedCategory === 'All' ? true : t.category === selectedCategory
      )
      .filter((t) =>
        priorityFilter === 'all' ? true : t.priority === priorityFilter
      )
      .filter((t) =>
        statusFilter === 'all'
          ? true
          : statusFilter === 'completed'
            ? t.completed
            : !t.completed
      )
      .filter((t) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          t.title.toLowerCase().includes(q) ||
          (t.notes || '').toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q)
        );
      });
  }, [todos, selectedCategory, priorityFilter, statusFilter, searchQuery]);

  const visibleMasterTasks = useMemo(() => {
    return showAllMasterTasks
      ? filteredMasterTasks
      : filteredMasterTasks.slice(0, 5);
  }, [filteredMasterTasks, showAllMasterTasks]);

  const inspectedTask =
    filteredMasterTasks.find((t) => t.id === selectedTaskId) ||
    filteredMasterTasks[0] ||
    null;

  const navItems: {
    id: PageRoute;
    label: string;
    icon: string;
    badge?: number;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: 'space_dashboard' },
    { id: 'tasks', label: 'My tasks', icon: 'checklist', badge: kpis.pendingCount },
    { id: 'calendar', label: 'Calendar', icon: 'calendar_month' },
    {
      id: 'reminders',
      label: 'Reminders',
      icon: 'notifications_active',
      badge: upcomingReminderSlots.length,
    },
    { id: 'analytics', label: 'Analytics', icon: 'bar_chart' },
    { id: 'categories', label: 'Categories', icon: 'folder_open' },
    { id: 'settings', label: 'Settings', icon: 'tune' },
  ];

  const nowFormatted = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const navigateTo = (next: PageRoute) => {
    setPage(next);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-light-surface dark:bg-dark-surface app-ambient-bg text-light-on-surface dark:text-dark-on-surface">
      {/* Mobile Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-2.5 bg-light-surface-container-lowest/85 dark:bg-dark-surface-container-low/85 backdrop-blur-xl border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Open navigation menu"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60"
          >
            <span className="material-symbols-outlined text-[20px]">
              {mobileMenuOpen ? 'close' : 'menu'}
            </span>
          </button>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary">
              <span className="material-symbols-outlined text-[16px]">
                task_alt
              </span>
            </span>
            <span className="font-headline text-base font-bold">SmartTodo</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsNotificationsOpen(true)}
            aria-label="Notifications"
            className="relative inline-flex items-center justify-center w-9 h-9 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60"
          >
            <span className="material-symbols-outlined text-[18px]">
              notifications
            </span>
            {activeReminders.length > 0 && (
              <span className="absolute -top-1 -right-1 px-1 min-w-4 h-4 rounded-full bg-light-error text-light-on-error text-[10px] font-bold flex items-center justify-center">
                {activeReminders.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            aria-label="Toggle theme"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60"
          >
            <span className="material-symbols-outlined text-[18px]">
              {theme === 'dark' ? 'light_mode' : 'dark_mode'}
            </span>
          </button>
        </div>
      </header>

      {/* Persistent Sidebar Navigation */}
      <aside
        aria-label="Main navigation"
        className={`${
          mobileMenuOpen ? 'flex fixed inset-y-0 left-0 z-40 w-72 shadow-2xl' : 'hidden'
        } lg:flex lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen flex-col justify-between bg-light-surface-container-lowest/90 dark:bg-dark-surface-container-low/90 backdrop-blur-xl border-r border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-5`}
      >
        <div className="flex flex-col gap-6 overflow-y-auto no-scrollbar">
          {/* Brand Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary">
                <span className="material-symbols-outlined text-[18px]">
                  task_alt
                </span>
              </span>
              <div className="flex flex-col">
                <span className="font-headline text-lg font-bold leading-none">
                  SmartTodo
                </span>
                <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Cloud Synced
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label="Toggle theme"
              className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface-variant border border-light-outline-variant/60 hover:bg-light-surface-container transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">
                {theme === 'dark' ? 'light_mode' : 'dark_mode'}
              </span>
            </button>
          </div>

          {/* Primary Nav */}
          <nav className="flex flex-col gap-1">
            {navItems.map((item) => {
              const active = page === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm transition-all ${
                    active
                      ? 'bg-gradient-to-r from-light-primary/15 to-light-secondary/10 dark:from-dark-primary/20 dark:to-dark-secondary/10 text-light-primary dark:text-dark-primary font-semibold shadow-xs'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-[18px]">
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={`font-label text-xs tabular-nums ${
                        item.id === 'reminders' && item.badge > 0
                          ? 'px-1.5 py-0.5 rounded-full bg-light-secondary/15 dark:bg-dark-secondary/15 text-light-secondary dark:text-dark-secondary'
                          : ''
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Categories Quick Filter */}
          <div className="flex flex-col gap-2 pt-4 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50">
            <span className="px-3 font-label text-[11px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Categories
            </span>
            <div className="flex flex-col gap-1">
              {categories.map((cat, idx) => {
                const dot =
                  idx % 3 === 0
                    ? 'bg-light-primary dark:bg-dark-primary'
                    : idx % 3 === 1
                      ? 'bg-light-secondary dark:bg-dark-secondary'
                      : 'bg-light-tertiary dark:bg-dark-tertiary';
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(
                        selectedCategory === cat ? 'All' : cat
                      );
                      navigateTo('tasks');
                    }}
                    className="flex items-center justify-between px-3 py-1.5 rounded-lg hover:bg-light-surface-container dark:hover:bg-dark-surface-container text-xs transition-colors"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${dot}`} />
                      <span className="truncate">{cat}</span>
                    </span>
                    <span className="font-label text-xs tabular-nums text-light-on-surface-variant">
                      {todos.filter((t) => !t.completed && t.category === cat).length}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* User Footer */}
        <div className="pt-4 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setIsAuthModalOpen(true)}
            className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-85 transition-opacity"
          >
            {session?.picture && !avatarError ? (
              <img
                src={session.picture}
                alt={session.name}
                referrerPolicy="no-referrer"
                onError={() => setAvatarError(true)}
                className="w-9 h-9 rounded-full object-cover shrink-0 border border-light-outline-variant/60 dark:border-dark-outline-variant/60"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center font-headline text-xs font-bold shrink-0">
                {session ? session.name.slice(0, 2).toUpperCase() : 'ST'}
              </div>
            )}
            <div className="flex flex-col min-w-0">
              <span className="font-title text-sm font-semibold truncate">
                {session ? session.name : 'Sign in to sync'}
              </span>
              <span className="font-body text-xs text-light-on-surface-variant truncate">
                {session ? session.email : 'Google or Email'}
              </span>
            </div>
          </button>
          {session ? (
            <button
              type="button"
              onClick={async () => {
                await fetch('/api/auth', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ action: 'logout', token: session.token }),
                }).catch(() => {});
                clearSession();
                setSession(null);
                showToast('Signed out');
              }}
              title="Sign out"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-light-on-surface-variant hover:text-light-error hover:bg-light-error-container/30"
            >
              <span className="material-symbols-outlined text-[18px]">logout</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              title="Sign in"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-light-primary dark:text-dark-primary hover:bg-light-primary/10"
            >
              <span className="material-symbols-outlined text-[18px]">login</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="flex-1 min-w-0 px-4 py-5 md:px-6 md:py-6 max-w-[1440px] mx-auto w-full pb-24 lg:pb-8">
        {/* ================= DASHBOARD VIEW ================= */}
        {page === 'dashboard' && (
          <div className="flex flex-col gap-6">
            {/* Greeting & CTA */}
            <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-label text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {nowFormatted}
                  </p>
                  <span className="inline-flex items-center gap-1 rounded-full bg-light-tertiary-container/60 dark:bg-dark-tertiary-container/40 px-2.5 py-0.5 text-[11px] font-medium text-light-tertiary dark:text-dark-tertiary">
                    <span className="material-symbols-outlined text-[13px]">
                      auto_delete
                    </span>
                    7-day auto-cleanup active
                  </span>
                </div>
                <h1 className="font-headline text-3xl md:text-4xl font-bold tracking-tight">
                  Welcome back{session ? `, ${session.name.split(' ')[0]}` : ''}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsSmartyOpen(true)}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-light-secondary/15 text-light-secondary dark:text-dark-secondary border border-light-secondary/30 font-label text-sm font-semibold hover:bg-light-secondary/25 transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    smart_toy
                  </span>
                  <span>Ask Smarty</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsNotificationsOpen(true)}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/80 font-label text-sm font-semibold hover:bg-light-surface-container-low"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    notifications
                  </span>
                  <span>Alerts ({activeReminders.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingTodo(null);
                    setIsTaskModalOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container font-label text-sm font-semibold transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    add
                  </span>
                  <span>New task</span>
                </button>
              </div>
            </section>

            {/* Quick Add Task Bar */}
            <section className="rounded-2xl bg-light-surface-container-lowest/95 dark:bg-dark-surface-container-low/95 backdrop-blur-md border border-light-outline-variant/70 dark:border-dark-outline-variant/70 p-4 shadow-sm focus-within:ring-2 focus-within:ring-light-primary/20 dark:focus-within:ring-dark-primary/25 transition-all">
              <form
                onSubmit={handleQuickAdd}
                className="flex flex-col lg:flex-row lg:items-center gap-2.5"
              >
                <div className="relative flex-1 flex items-center">
                  <span className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary absolute left-3 pointer-events-none">
                    add_task
                  </span>
                  <input
                    type="text"
                    value={quickTitle}
                    onChange={(e) => setQuickTitle(e.target.value)}
                    placeholder='Prompt a task... e.g. "Client meeting Eve 6 Pm" or "Daily standup 9:30 AM"'
                    className="w-full rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 pl-10 pr-3 py-2.5 text-sm placeholder:text-light-outline focus:border-light-primary outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={quickCategory}
                    onChange={(e) => setQuickCategory(e.target.value as Category)}
                    aria-label="Category"
                    className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 px-3 py-2 font-label text-xs font-medium"
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <select
                    value={quickPriority}
                    onChange={(e) => setQuickPriority(e.target.value as Priority)}
                    aria-label="Priority"
                    className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 px-3 py-2 font-label text-xs font-medium"
                  >
                    <option value="medium">Medium priority</option>
                    <option value="high">High priority</option>
                    <option value="low">Low priority</option>
                  </select>
                  <select
                    value={quickReminder}
                    onChange={(e) =>
                      setQuickReminder(
                        e.target.value as
                          | 'before_start'
                          | 'custom_minutes'
                          | 'none'
                      )
                    }
                    aria-label="Reminder timing"
                    className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 px-3 py-2 font-label text-xs font-medium"
                  >
                    <option value="before_start">10m &amp; 5m before</option>
                    <option value="custom_minutes">
                      10m, 5m + Custom min...
                    </option>
                    <option value="none">No reminder</option>
                  </select>
                  {quickReminder === 'custom_minutes' && (
                    <div className="flex items-center gap-1 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 px-2 py-1.5">
                      <input
                        type="number"
                        min={1}
                        max={1440}
                        value={quickCustomMinutes}
                        onChange={(e) =>
                          setQuickCustomMinutes(
                            Math.max(1, Number(e.target.value) || 15)
                          )
                        }
                        aria-label="Custom minutes before"
                        className="w-12 bg-transparent text-xs font-semibold outline-none text-center"
                      />
                      <span className="font-label text-[11px] text-light-on-surface-variant">
                        min before
                      </span>
                    </div>
                  )}
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container font-label text-sm font-semibold transition-colors"
                  >
                    Add task
                  </button>
                </div>
              </form>
              {parsedPromptPreview && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span className="font-semibold text-light-primary dark:text-dark-primary">
                    Smart Parse:
                  </span>
                  <span>&ldquo;{parsedPromptPreview.title}&rdquo;</span>
                  <span>•</span>
                  <span>{formatDueDateLabel(parsedPromptPreview.dueDate)}</span>
                  {parsedPromptPreview.dueTime && (
                    <>
                      <span>•</span>
                      <span>
                        {formatTime12h(parsedPromptPreview.dueTime)} (10m &amp;
                        5m before alerts)
                      </span>
                    </>
                  )}
                  {parsedPromptPreview.dailyRepeat && (
                    <span className="px-2 py-0.5 rounded-full bg-light-tertiary/15 text-light-tertiary dark:text-dark-tertiary font-semibold">
                      Daily
                    </span>
                  )}
                </div>
              )}
            </section>

            {/* KPI Summary Strip */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
              <button
                type="button"
                onClick={() => navigateTo('tasks')}
                className="modern-card text-left rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col justify-between gap-3 hover:border-light-primary/50"
              >
                <header className="flex items-center justify-between w-full">
                  <span className="font-label text-xs font-medium text-light-on-surface-variant">
                    Today&apos;s tasks
                  </span>
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary">
                    <span className="material-symbols-outlined text-[18px]">
                      today
                    </span>
                  </span>
                </header>
                <div className="flex items-baseline justify-between gap-2 w-full">
                  <p className="font-headline text-3xl font-semibold tabular-nums">
                    {kpis.todayTotal}
                  </p>
                  <span className="font-label text-[11px] text-light-on-surface-variant tabular-nums">
                    {kpis.todayRemaining} remaining
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => navigateTo('tasks')}
                className="modern-card text-left rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col justify-between gap-3 hover:border-light-secondary/50"
              >
                <header className="flex items-center justify-between w-full">
                  <span className="font-label text-xs font-medium text-light-on-surface-variant">
                    Pending tasks
                  </span>
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-light-secondary/10 dark:bg-dark-secondary/15 text-light-secondary dark:text-dark-secondary">
                    <span className="material-symbols-outlined text-[18px]">
                      pending_actions
                    </span>
                  </span>
                </header>
                <div className="flex items-baseline justify-between gap-2 w-full">
                  <p className="font-headline text-3xl font-semibold tabular-nums">
                    {kpis.pendingCount}
                  </p>
                  <span className="font-label text-[11px] text-light-on-surface-variant">
                    Active queue
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => navigateTo('analytics')}
                className="modern-card text-left rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col justify-between gap-3 hover:border-light-tertiary/50"
              >
                <header className="flex items-center justify-between w-full">
                  <span className="font-label text-xs font-medium text-light-on-surface-variant">
                    Completed
                  </span>
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-light-tertiary/10 dark:bg-dark-tertiary/15 text-light-tertiary dark:text-dark-tertiary">
                    <span className="material-symbols-outlined text-[18px]">
                      verified
                    </span>
                  </span>
                </header>
                <div className="flex items-baseline justify-between gap-2 w-full">
                  <p className="font-headline text-3xl font-semibold tabular-nums">
                    {kpis.completedCount}
                  </p>
                  <span className="font-label text-[11px] text-light-tertiary dark:text-dark-tertiary tabular-nums">
                    {kpis.rate}% rate
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setDashFilter('overdue')}
                className="modern-card text-left rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col justify-between gap-3 hover:border-light-error/50"
              >
                <header className="flex items-center justify-between w-full">
                  <span className="font-label text-xs font-medium text-light-on-surface-variant">
                    Overdue
                  </span>
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-light-error/10 dark:bg-dark-error/15 text-light-error dark:text-dark-error">
                    <span className="material-symbols-outlined text-[18px]">
                      schedule
                    </span>
                  </span>
                </header>
                <div className="flex items-baseline justify-between gap-2 w-full">
                  <p className="font-headline text-3xl font-semibold text-light-error dark:text-dark-error tabular-nums">
                    {kpis.overdueCount}
                  </p>
                  <span className="font-label text-[11px] text-light-error dark:text-dark-error">
                    {kpis.overdueCount > 0 ? 'Needs attention' : 'All clear'}
                  </span>
                </div>
              </button>
            </section>

            {/* Bento Grid */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Left 7 cols */}
              <div className="lg:col-span-7 flex flex-col gap-4">
                <article className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col gap-4">
                  <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h2 className="font-headline text-lg font-semibold">
                        Today&apos;s tasks
                      </h2>
                      <p className="font-body text-xs text-light-on-surface-variant">
                        Click checkbox to complete • Tap title to customize
                        reminder time
                      </p>
                    </div>
                    <div className="flex items-center gap-1 p-1 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container">
                      {(['all', 'pending', 'overdue'] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setDashFilter(f)}
                          className={`px-2.5 py-1 rounded-md font-label text-xs font-medium capitalize ${
                            dashFilter === f
                              ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                              : 'text-light-on-surface-variant'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </header>

                  {dashboardTasks.length === 0 ? (
                    <p className="text-sm text-light-on-surface-variant py-6 text-center">
                      No tasks match this filter.
                    </p>
                  ) : (
                    <>
                      <ul className="flex flex-col gap-2">
                        {dashboardTasks.map((t) => {
                          const overdue = isOverdue(t);
                          return (
                            <li
                              key={t.id}
                              className={`flex items-start justify-between gap-3 p-3 rounded-lg border transition-colors ${
                                t.completed
                                  ? 'bg-light-surface-container-low/30 dark:bg-dark-surface-container/30 border-light-outline-variant/40 opacity-75'
                                  : overdue
                                    ? 'bg-light-error-container/25 dark:bg-dark-error-container/20 border-light-error/25'
                                    : 'bg-light-surface-container-low/60 dark:bg-dark-surface-container/60 border-light-outline-variant/50 hover:border-light-primary/40'
                              }`}
                            >
                              <div className="flex items-start gap-3 min-w-0">
                                <button
                                  type="button"
                                  onClick={() => handleToggleTodo(t.id)}
                                  aria-label="Toggle task complete"
                                  className={`mt-0.5 w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 transition-colors ${
                                    t.completed
                                      ? 'bg-light-tertiary border-light-tertiary text-light-on-tertiary'
                                      : overdue
                                        ? 'border-light-error'
                                        : 'border-light-outline hover:border-light-primary'
                                  }`}
                                >
                                  {t.completed && (
                                    <span className="material-symbols-outlined text-[14px]">
                                      check
                                    </span>
                                  )}
                                </button>
                                <div
                                  onClick={() => {
                                    setEditingTodo(t);
                                    setIsTaskModalOpen(true);
                                  }}
                                  className="cursor-pointer flex flex-col gap-0.5 min-w-0"
                                >
                                  <span
                                    className={`font-title text-sm font-semibold ${
                                      t.completed ? 'line-through opacity-60' : ''
                                    }`}
                                  >
                                    {t.title}
                                  </span>
                                  <div className="flex flex-wrap items-center gap-2 font-label text-[11px] text-light-on-surface-variant tabular-nums">
                                    <span
                                      className={
                                        overdue
                                          ? 'text-light-error font-semibold'
                                          : ''
                                      }
                                    >
                                      {formatDueDateLabel(t.dueDate)}
                                      {t.dueTime
                                        ? ` • ${formatTime12h(t.dueTime)}`
                                        : ''}
                                    </span>
                                    <span>•</span>
                                    <span>{t.category}</span>
                                    {!t.completed && (
                                      <>
                                        <span>•</span>
                                        <span>
                                          {getReminderBadgeText(t, settings)}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded-full font-label text-[11px] font-medium capitalize shrink-0 ${
                                  t.completed
                                    ? 'bg-light-tertiary/15 text-light-tertiary dark:text-dark-tertiary'
                                    : t.priority === 'high'
                                      ? 'bg-light-primary/10 text-light-primary dark:text-dark-primary'
                                      : 'bg-light-surface-container-high text-light-on-surface-variant'
                                }`}
                              >
                                {t.completed ? 'Done' : t.priority}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                      {dashboardFilteredTasks.length > 5 && (
                        <button
                          type="button"
                          onClick={() => setShowAllDashTasks((v) => !v)}
                          className="w-full py-2 rounded-lg border border-light-outline-variant/70 font-label text-xs font-semibold text-light-primary dark:text-dark-primary hover:bg-light-surface-container-low transition-colors"
                        >
                          {showAllDashTasks
                            ? 'View less'
                            : `View more (${dashboardFilteredTasks.length - 5} more)`}
                        </button>
                      )}
                    </>
                  )}
                </article>

                {/* Weekly Productivity Chart */}
                <article className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col gap-4">
                  <header className="flex items-center justify-between">
                    <div>
                      <h2 className="font-headline text-lg font-semibold">
                        Weekly productivity
                      </h2>
                      <p className="font-body text-xs text-light-on-surface-variant">
                        Tasks completed vs. scheduled this week
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="font-headline text-2xl font-bold text-light-tertiary dark:text-dark-tertiary tabular-nums">
                        {kpis.rate}%
                      </span>
                      <p className="font-label text-[11px] text-light-on-surface-variant">
                        Completion
                      </p>
                    </div>
                  </header>

                  <div className="grid grid-cols-7 gap-2 items-end h-36 pt-4 border-b border-light-outline-variant/50 pb-2">
                    {weeklyBars.map((bar) => (
                      <div
                        key={bar.label}
                        className="flex flex-col items-center gap-1.5 h-full justify-end"
                      >
                        <div
                          className={`w-full max-w-[32px] rounded-t transition-all ${
                            bar.isToday
                              ? 'bg-light-primary dark:bg-dark-primary'
                              : bar.isPast
                                ? 'bg-light-tertiary dark:bg-dark-tertiary'
                                : 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest'
                          }`}
                          style={{ height: `${bar.pct}%` }}
                        />
                        <span
                          className={`font-label text-[11px] ${
                            bar.isToday
                              ? 'font-bold text-light-primary dark:text-dark-primary'
                              : 'text-light-on-surface-variant'
                          }`}
                        >
                          {bar.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </article>
              </div>

              {/* Right 5 cols: Upcoming Reminders */}
              <div className="lg:col-span-5 flex flex-col gap-4">
                <article className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col gap-4">
                  <header className="flex items-center justify-between">
                    <div>
                      <h2 className="font-headline text-lg font-semibold">
                        Upcoming reminders
                      </h2>
                      <p className="font-body text-xs text-light-on-surface-variant">
                        Email, Web Push &amp; Windows Notifications queue
                      </p>
                    </div>
                    <span className="font-label text-xs px-2 py-0.5 rounded-full bg-light-secondary/15 text-light-secondary dark:text-dark-secondary tabular-nums">
                      {upcomingReminderSlots.length} queued
                    </span>
                  </header>

                  {upcomingReminderSlots.length === 0 ? (
                    <p className="text-sm text-light-on-surface-variant py-6 text-center">
                      No upcoming reminders queued.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      {upcomingReminderSlots.map(({ todo, slot }) => (
                        <div
                          key={slot.key}
                          className="p-3 rounded-lg bg-light-surface-container-low/70 dark:bg-dark-surface-container/70 border border-light-outline-variant/50 flex flex-col gap-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex flex-col gap-0.5">
                              <span className="font-title text-sm font-semibold">
                                {todo.title}
                              </span>
                              <span className="font-label text-xs text-light-on-surface-variant tabular-nums">
                                {slot.label}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTodo(todo);
                                setIsTaskModalOpen(true);
                              }}
                              className="text-xs font-semibold text-light-primary dark:text-dark-primary hover:underline"
                            >
                              Edit time
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => navigateTo('settings')}
                    className="w-full py-2 rounded-lg border border-light-outline-variant/70 text-xs font-semibold hover:bg-light-surface-container-low transition-colors"
                  >
                    Configure Email / Web Push / AI Sync
                  </button>
                </article>
              </div>
            </section>
          </div>
        )}

        {/* ================= MY TASKS MASTER-DETAIL VIEW ================= */}
        {page === 'tasks' && (
          <div className="flex flex-col gap-6">
            <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="flex flex-col gap-1">
                <p className="font-label text-xs font-medium text-light-on-surface-variant">
                  Task workspace • Tap any task to inspect or edit custom reminders
                </p>
                <h1 className="font-headline text-3xl md:text-4xl font-bold tracking-tight">
                  My tasks
                </h1>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingTodo(null);
                  setIsTaskModalOpen(true);
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container font-label text-sm font-semibold"
              >
                <span className="material-symbols-outlined text-[18px]">add</span>
                <span>Create task</span>
              </button>
            </section>

            {/* Search & Filter Toolbar */}
            <section className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/70 p-3.5 flex flex-col gap-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="relative flex-1 flex items-center">
                  <span className="material-symbols-outlined text-[18px] text-light-outline absolute left-3 pointer-events-none">
                    search
                  </span>
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search tasks, notes, or categories..."
                    className="w-full rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 pl-9 pr-3 py-2 text-sm outline-none focus:border-light-primary"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={priorityFilter}
                    onChange={(e) =>
                      setPriorityFilter(e.target.value as 'all' | Priority)
                    }
                    className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 px-3 py-2 font-label text-xs font-medium"
                  >
                    <option value="all">All priorities</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(
                        e.target.value as 'all' | 'pending' | 'completed'
                      )
                    }
                    className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 px-3 py-2 font-label text-xs font-medium"
                  >
                    <option value="all">All statuses</option>
                    <option value="pending">Pending</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
              </div>

              {/* Category Filter Pills */}
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pt-1 border-t border-light-outline-variant/40">
                <span className="font-label text-[11px] font-semibold text-light-on-surface-variant mr-1 shrink-0">
                  Category:
                </span>
                {(['All', ...categories] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`shrink-0 rounded-full px-3 py-1 font-label text-xs font-semibold transition-colors ${
                      selectedCategory === cat
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant hover:bg-light-surface-container-high'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </section>

            {/* Master-Detail Split */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <article className="lg:col-span-7 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col gap-3">
                <header className="flex items-center justify-between">
                  <h2 className="font-headline text-lg font-semibold">
                    Tasks {selectedCategory !== 'All' ? `• ${selectedCategory}` : ''}
                  </h2>
                  <span className="font-label text-xs text-light-on-surface-variant tabular-nums">
                    {filteredMasterTasks.length} tasks
                  </span>
                </header>

                {filteredMasterTasks.length === 0 ? (
                  <p className="text-sm text-light-on-surface-variant py-8 text-center">
                    No tasks found.
                  </p>
                ) : (
                  <>
                    <ul className="flex flex-col gap-2">
                      {visibleMasterTasks.map((t) => {
                        const selected = inspectedTask?.id === t.id;
                        return (
                          <li
                            key={t.id}
                            onClick={() => setSelectedTaskId(t.id)}
                            className={`cursor-pointer p-3 rounded-lg border flex items-start justify-between gap-3 transition-colors ${
                              selected
                                ? 'bg-light-primary/5 dark:bg-dark-primary/10 border-light-primary/40'
                                : 'bg-light-surface-container-low/60 dark:bg-dark-surface-container/60 border-light-outline-variant/50 hover:border-light-primary/30'
                            }`}
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <input
                                type="checkbox"
                                checked={t.completed}
                                onChange={(e) => {
                                  e.stopPropagation();
                                  handleToggleTodo(t.id);
                                }}
                                className="mt-1 rounded text-light-primary"
                              />
                              <div className="flex flex-col gap-0.5 min-w-0">
                                <span
                                  className={`font-title text-sm font-semibold ${
                                    t.completed ? 'line-through opacity-60' : ''
                                  }`}
                                >
                                  {t.title}
                                </span>
                                <span className="font-label text-xs text-light-on-surface-variant tabular-nums">
                                  {formatDueDateLabel(t.dueDate)}
                                  {t.dueTime ? ` • ${formatTime12h(t.dueTime)}` : ''}{' '}
                                  • {t.category}
                                </span>
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high font-label text-[11px] capitalize shrink-0">
                              {t.priority}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                    {filteredMasterTasks.length > 5 && (
                      <button
                        type="button"
                        onClick={() => setShowAllMasterTasks((v) => !v)}
                        className="w-full py-2 rounded-lg border border-light-outline-variant/70 font-label text-xs font-semibold text-light-primary dark:text-dark-primary hover:bg-light-surface-container-low transition-colors"
                      >
                        {showAllMasterTasks
                          ? 'View less'
                          : `View more (${filteredMasterTasks.length - 5} more)`}
                      </button>
                    )}
                  </>
                )}
              </article>

              {/* Task Inspector */}
              <aside className="lg:col-span-5 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col gap-4">
                {!inspectedTask ? (
                  <p className="text-sm text-light-on-surface-variant py-8 text-center">
                    Select a task to view details.
                  </p>
                ) : (
                  <>
                    <header className="flex items-start justify-between gap-2 pb-3 border-b border-light-outline-variant/50">
                      <div className="flex flex-col gap-1">
                        <span className="font-label text-xs font-medium text-light-primary dark:text-dark-primary">
                          Task detail • {inspectedTask.category}
                        </span>
                        <h2 className="font-headline text-lg font-semibold">
                          {inspectedTask.title}
                        </h2>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTodo(inspectedTask);
                            setIsTaskModalOpen(true);
                          }}
                          title="Edit task"
                          className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-light-surface-container"
                        >
                          <span className="material-symbols-outlined text-[18px]">
                            edit
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTodo(inspectedTask.id)}
                          title="Delete task"
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-light-error hover:bg-light-error-container/30"
                        >
                          <span className="material-symbols-outlined text-[18px]">
                            delete
                          </span>
                        </button>
                      </div>
                    </header>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container flex flex-col gap-0.5">
                        <span className="font-label text-[11px] text-light-on-surface-variant">
                          Due date &amp; time
                        </span>
                        <span className="font-title text-sm font-semibold tabular-nums">
                          {formatDueDateLabel(inspectedTask.dueDate)}
                          {inspectedTask.dueTime
                            ? ` • ${formatTime12h(inspectedTask.dueTime)}`
                            : ''}
                        </span>
                      </div>
                      <div className="p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container flex flex-col gap-1">
                        <span className="font-label text-[11px] text-light-on-surface-variant">
                          Category
                        </span>
                        <select
                          value={inspectedTask.category}
                          onChange={(e) =>
                            handleChangeTaskCategory(
                              inspectedTask.id,
                              e.target.value as Category
                            )
                          }
                          aria-label="Change task category"
                          className="rounded-md border border-light-outline-variant/70 bg-light-surface-container-lowest dark:bg-dark-surface-container-high px-2 py-1 font-title text-xs font-semibold outline-none focus:border-light-primary"
                        >
                          {categories.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {inspectedTask.notes && (
                      <div className="flex flex-col gap-1">
                        <span className="font-label text-xs font-semibold">
                          Notes
                        </span>
                        <p className="font-body text-sm text-light-on-surface-variant">
                          {inspectedTask.notes}
                        </p>
                      </div>
                    )}

                    <div className="flex flex-col gap-2 pt-2 border-t border-light-outline-variant/40">
                      <div className="flex items-center justify-between">
                        <span className="font-label text-xs font-semibold">
                          Scheduled reminders
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTodo(inspectedTask);
                            setIsTaskModalOpen(true);
                          }}
                          className="font-label text-xs font-semibold text-light-primary dark:text-dark-primary hover:underline"
                        >
                          Customize time
                        </button>
                      </div>
                      <div className="flex flex-col gap-1.5">
                        {getReminderSlotsForTodo(inspectedTask, settings).map(
                          (slot) => (
                            <div
                              key={slot.key}
                              className="flex items-center justify-between px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container text-xs"
                            >
                              <span>{slot.label}</span>
                              <span className="text-light-tertiary dark:text-dark-tertiary font-semibold">
                                Scheduled
                              </span>
                            </div>
                          )
                        )}
                      </div>
                      {inspectedTask.reminderTiming !== 'none' && (
                        <a
                          href={getGoogleCalendarUrl(inspectedTask)}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 block py-2 rounded-lg bg-light-primary/10 text-light-primary dark:text-dark-primary text-center text-xs font-semibold hover:bg-light-primary/20"
                        >
                          + Highlight in Google Calendar
                        </a>
                      )}
                    </div>
                  </>
                )}
              </aside>
            </section>
          </div>
        )}

        {page === 'calendar' && (
          <CalendarView
            todos={todos}
            onNewTask={() => {
              setEditingTodo(null);
              setIsTaskModalOpen(true);
            }}
            onEditTask={(t) => {
              setEditingTodo(t);
              setIsTaskModalOpen(true);
            }}
          />
        )}

        {page === 'reminders' && (
          <RemindersView
            todos={todos}
            settings={settings}
            channels={channels}
            activeReminders={activeReminders}
            permissionState={permissionState}
            onDismissReminder={dismissReminder}
            onDismissAll={dismissAll}
            onNewTask={() => {
              setEditingTodo(null);
              setIsTaskModalOpen(true);
            }}
            onOpenSettings={() => navigateTo('settings')}
          />
        )}

        {page === 'analytics' && (
          <AnalyticsView todos={todos} categories={categories} />
        )}

        {page === 'categories' && (
          <CategoriesView
            todos={todos}
            categories={categories}
            onAddCategory={handleAddCategory}
            onDeleteCategory={handleDeleteCategory}
            onSelectCategory={(cat) => {
              setSelectedCategory(cat);
              navigateTo('tasks');
            }}
          />
        )}

        {page === 'settings' && (
          <SettingsView
            userId={session ? session.email : userId}
            todos={todos}
            settings={settings}
            channels={channels}
            pushSubscription={pushSubscription}
            permissionState={permissionState}
            onUpdateSettings={handleUpdateSettings}
            onUpdateChannels={handleUpdateChannels}
            onUpdatePushSubscription={setPushSubscription}
            onRequestPermission={requestNotificationPermission}
            onSendLocalTest={sendTestNotification}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container-low/95 dark:bg-dark-surface-container-low/95 backdrop-blur-md px-2 py-2">
        <button
          type="button"
          onClick={() => navigateTo('dashboard')}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-semibold ${
            page === 'dashboard'
              ? 'text-light-primary dark:text-dark-primary'
              : 'text-light-on-surface-variant'
          }`}
        >
          <span className="material-symbols-outlined text-[20px]">
            space_dashboard
          </span>
          <span>Home</span>
        </button>
        <button
          type="button"
          onClick={() => navigateTo('tasks')}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-semibold ${
            page === 'tasks'
              ? 'text-light-primary dark:text-dark-primary'
              : 'text-light-on-surface-variant'
          }`}
        >
          <span className="material-symbols-outlined text-[20px]">
            checklist
          </span>
          <span>Tasks</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setEditingTodo(null);
            setIsTaskModalOpen(true);
          }}
          aria-label="New task"
          className="-mt-6 flex h-13 w-13 items-center justify-center rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-lg"
        >
          <span className="material-symbols-outlined text-[24px]">add</span>
        </button>
        <button
          type="button"
          onClick={() => navigateTo('reminders')}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-semibold ${
            page === 'reminders'
              ? 'text-light-primary dark:text-dark-primary'
              : 'text-light-on-surface-variant'
          }`}
        >
          <span className="material-symbols-outlined text-[20px]">
            notifications_active
          </span>
          <span>Reminders</span>
        </button>
        <button
          type="button"
          onClick={() => navigateTo('settings')}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-semibold ${
            page === 'settings'
              ? 'text-light-primary dark:text-dark-primary'
              : 'text-light-on-surface-variant'
          }`}
        >
          <span className="material-symbols-outlined text-[20px]">tune</span>
          <span>Settings</span>
        </button>
      </nav>

      {/* Toast Notification */}
      {(toastMsg || latestToast) && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-lg bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface shadow-lg"
        >
          <span className="material-symbols-outlined text-[18px] text-light-tertiary dark:text-dark-tertiary">
            check_circle
          </span>
          <span className="font-body text-sm">
            {latestToast ? `Reminder: ${latestToast.title}` : toastMsg}
          </span>
          {!latestToast && toastCalendarUrl && (
            <a
              href={toastCalendarUrl}
              target="_blank"
              rel="noreferrer"
              className="ml-2 rounded-md bg-light-primary dark:bg-dark-primary px-2.5 py-1 text-xs font-semibold text-light-on-primary dark:text-dark-on-primary"
            >
              Highlight in Google Calendar
            </a>
          )}
          {latestToast && (
            <button
              type="button"
              onClick={clearToast}
              className="ml-2 text-xs underline"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* Desktop Floating Smarty Button */}
      <button
        type="button"
        onClick={() => setIsSmartyOpen(true)}
        className="hidden lg:inline-flex fixed bottom-6 right-6 z-40 items-center gap-2 rounded-full bg-light-primary dark:bg-dark-primary px-4 py-3 text-light-on-primary dark:text-dark-on-primary shadow-xl hover:bg-light-primary-container transition-transform active:scale-95"
      >
        <span className="material-symbols-outlined text-[20px]">smart_toy</span>
        <span className="font-label text-sm font-semibold">
          {wakeWordEnabled ? 'Smarty Listening...' : 'Hey Smarty'}
        </span>
      </button>

      {/* Modals */}
      <SmartyModal
        isOpen={isSmartyOpen}
        messages={smartyMessages}
        wakeWordEnabled={wakeWordEnabled}
        voiceReplyEnabled={voiceReplyEnabled}
        isListeningCommand={isListeningCommand}
        liveTranscript={liveTranscript}
        micError={micError}
        speechSupported={speechSupported}
        onClose={() => setIsSmartyOpen(false)}
        onSendCommand={handleSmartyCommand}
        onStartVoiceCommand={startVoiceCommand}
        onToggleWakeWord={() => setWakeWordEnabled((v) => !v)}
        onToggleVoiceReply={() => setVoiceReplyEnabled((v) => !v)}
      />

      <AuthModal
        isOpen={isAuthModalOpen}
        promptMessage={authPromptMessage}
        onClose={() => {
          setIsAuthModalOpen(false);
          setAuthPromptMessage(null);
        }}
        onSuccess={async (nextSession) => {
          setAuthPromptMessage(null);
          setAvatarError(false);
          saveSession(nextSession);
          setSession(nextSession);
          setUserId(nextSession.email);
          saveUserId(nextSession.email);
          // Immediately pull existing tasks/categories for this email across devices
          try {
            const res = await fetch(
              `/api/tasks?userId=${encodeURIComponent(nextSession.email)}`
            );
            if (res.ok) {
              const data = (await res.json()) as {
                todos?: Todo[];
                categories?: string[];
              };
              if (Array.isArray(data.todos) && data.todos.length > 0) {
                setTodos(data.todos);
                saveTodos(data.todos);
              }
              if (Array.isArray(data.categories) && data.categories.length > 0) {
                setCategories(data.categories);
                saveCategories(data.categories);
              }
            }
          } catch {
            // Ignore
          }
          showToast(`Signed in as ${nextSession.email}`);
        }}
      />

      <TaskModal
        isOpen={isTaskModalOpen}
        editingTodo={editingTodo}
        settings={settings}
        categories={categories}
        onClose={() => {
          setIsTaskModalOpen(false);
          setEditingTodo(null);
        }}
        onSave={handleSaveTask}
      />

      <NotificationDrawer
        isOpen={isNotificationsOpen}
        reminders={activeReminders}
        onClose={() => setIsNotificationsOpen(false)}
        onDismiss={dismissReminder}
        onDismissAll={dismissAll}
        onCompleteTask={(todoId, remKey) => {
          handleToggleTodo(todoId);
          dismissReminder(remKey);
        }}
      />
    </div>
  );
}

export default App;
