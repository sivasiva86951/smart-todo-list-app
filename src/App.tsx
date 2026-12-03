import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  CalendarDays,
  CheckCircle2,
  Clock,
  Inbox,
  Moon,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import {
  Category,
  FilterView,
  NotificationChannels,
  ReminderSettings,
  Todo,
} from './types/todo';
import {
  formatDueDateLabel,
  formatTime12h,
  getTodayISO,
  getTomorrowISO,
  isOverdue,
} from './utils/dateUtils';
import {
  getOrCreateUserId,
  loadChannels,
  loadSettings,
  loadTheme,
  loadTodos,
  saveChannels,
  saveSettings,
  saveTheme,
  saveTodos,
} from './utils/storage';
import { syncWithBackend } from './utils/pushClient';
import { useReminders } from './hooks/useReminders';
import { TodoItem } from './components/TodoItem';
import { TaskModal } from './components/TaskModal';
import { ReminderSettingsModal } from './components/ReminderSettingsModal';
import { NotificationDrawer } from './components/NotificationDrawer';

const CATEGORIES: ('All' | Category)[] = [
  'All',
  'Work',
  'Personal',
  'Health',
  'Errands',
  'Other',
];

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
  const [userId] = useState<string>(() => getOrCreateUserId());
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadTheme());
  const [activeView, setActiveView] = useState<FilterView>('all');
  const [selectedCategory, setSelectedCategory] = useState<'All' | Category>(
    'All'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [quickTitle, setQuickTitle] = useState('');
  const [quickDateMode, setQuickDateMode] = useState<'today' | 'tomorrow'>(
    'today'
  );
  const [quickReminderMode, setQuickReminderMode] = useState<
    'same_day_before_9am' | 'previous_day' | 'both'
  >('same_day_before_9am');

  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [editingTodo, setEditingTodo] = useState<Todo | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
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

  useEffect(() => {
    const timer = window.setTimeout(() => {
      syncWithBackend({
        userId,
        todos,
        settings,
        channels,
        pushSubscription,
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [userId, todos, settings, channels, pushSubscription]);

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

  const handleSaveTask = (
    data: Omit<Todo, 'id' | 'createdAt' | 'completed'>
  ) => {
    if (editingTodo) {
      handleUpdateTodos((prev) =>
        prev.map((t) => (t.id === editingTodo.id ? { ...t, ...data } : t))
      );
      setEditingTodo(null);
    } else {
      const newTodo: Todo = {
        ...data,
        id:
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `todo_${Date.now()}`,
        completed: false,
        createdAt: new Date().toISOString(),
      };
      handleUpdateTodos((prev) => [newTodo, ...prev]);
    }
  };

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    const dueDate =
      quickDateMode === 'tomorrow' ? getTomorrowISO() : getTodayISO();
    const newTodo: Todo = {
      id:
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `todo_${Date.now()}`,
      title: quickTitle.trim(),
      dueDate,
      priority: 'medium',
      category: selectedCategory === 'All' ? 'Personal' : selectedCategory,
      reminderTiming: quickReminderMode,
      customReminder: {
        previousDayEnabled:
          quickReminderMode === 'previous_day' || quickReminderMode === 'both',
        previousDayTime: settings.previousDayTime,
        sameDayEnabled:
          quickReminderMode === 'same_day_before_9am' ||
          quickReminderMode === 'both',
        sameDayTime: settings.sameDayMorningTime,
      },
      completed: false,
      createdAt: new Date().toISOString(),
    };
    handleUpdateTodos((prev) => [newTodo, ...prev]);
    setQuickTitle('');
  };

  const handleToggleTodo = (id: string) => {
    handleUpdateTodos((prev) =>
      prev.map((t) =>
        t.id === id
          ? {
              ...t,
              completed: !t.completed,
              completedAt: !t.completed ? new Date().toISOString() : undefined,
            }
          : t
      )
    );
  };

  const handleDeleteTodo = (id: string) => {
    handleUpdateTodos((prev) => prev.filter((t) => t.id !== id));
  };

  const today = getTodayISO();
  const tomorrow = getTomorrowISO();

  const counts = useMemo(() => {
    const active = todos.filter((t) => !t.completed);
    return {
      all: active.length,
      today: active.filter((t) => t.dueDate === today || isOverdue(t)).length,
      upcoming: active.filter((t) => t.dueDate > today).length,
      reminders: active.filter((t) => t.reminderTiming !== 'none').length,
      completed: todos.filter((t) => t.completed).length,
    };
  }, [todos, today]);

  const todayStats = useMemo(() => {
    const todayTasks = todos.filter((t) => t.dueDate === today);
    const done = todayTasks.filter((t) => t.completed).length;
    const total = todayTasks.length;
    const pct = total === 0 ? 0 : Math.round((done / total) * 100);
    return { done, total, pct };
  }, [todos, today]);

  const filteredTodos = useMemo(() => {
    return todos
      .filter((todo) => {
        if (activeView === 'completed') return todo.completed;
        if (todo.completed) return false;
        if (activeView === 'today')
          return todo.dueDate === today || isOverdue(todo);
        if (activeView === 'upcoming') return todo.dueDate > today;
        if (activeView === 'reminders') return todo.reminderTiming !== 'none';
        return true;
      })
      .filter((todo) =>
        selectedCategory === 'All' ? true : todo.category === selectedCategory
      )
      .filter((todo) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          todo.title.toLowerCase().includes(q) ||
          (todo.notes || '').toLowerCase().includes(q) ||
          todo.category.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        const prioRank = { high: 0, medium: 1, low: 2 };
        return prioRank[a.priority] - prioRank[b.priority];
      });
  }, [todos, activeView, selectedCategory, searchQuery, today]);

  const groupedSections = useMemo(() => {
    if (activeView === 'completed') {
      return [{ label: 'Completed Tasks', items: filteredTodos }];
    }
    const overdueItems = filteredTodos.filter((t) => isOverdue(t));
    const todayItems = filteredTodos.filter(
      (t) => !isOverdue(t) && t.dueDate === today
    );
    const tomorrowItems = filteredTodos.filter(
      (t) => !isOverdue(t) && t.dueDate === tomorrow
    );
    const laterItems = filteredTodos.filter(
      (t) => !isOverdue(t) && t.dueDate > tomorrow
    );

    return [
      { label: 'Overdue', items: overdueItems },
      { label: 'Today', items: todayItems },
      { label: 'Tomorrow', items: tomorrowItems },
      { label: 'Upcoming', items: laterItems },
    ].filter((g) => g.items.length > 0);
  }, [filteredTodos, activeView, today, tomorrow]);

  const navItems: {
    id: FilterView;
    label: string;
    icon: typeof Inbox;
    count: number;
  }[] = [
    { id: 'all', label: 'All Tasks', icon: Inbox, count: counts.all },
    { id: 'today', label: 'Today', icon: CalendarDays, count: counts.today },
    { id: 'upcoming', label: 'Upcoming', icon: Clock, count: counts.upcoming },
    { id: 'reminders', label: 'Reminders', icon: Bell, count: counts.reminders },
    {
      id: 'completed',
      label: 'Completed',
      icon: CheckCircle2,
      count: counts.completed,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors duration-200 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto flex min-h-screen max-w-6xl">
        {/* Desktop Sidebar */}
        <aside className="hidden w-72 shrink-0 flex-col border-r border-slate-200/80 bg-white/80 p-5 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/60 md:flex">
          <div className="flex items-center justify-between pb-6">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/25">
                <BellRing className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                  Remindly
                </h1>
                <p className="text-[11px] font-medium text-slate-400">
                  Smart To-Do & Alerts
                </p>
              </div>
            </div>
          </div>

          {/* Today Progress Card */}
          <div className="mb-6 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 p-4 text-white shadow-lg shadow-indigo-500/20">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-100">
                Today&apos;s Progress
              </span>
              <span className="text-sm font-bold">{todayStats.pct}%</span>
            </div>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/20">
              <div
                className="h-full rounded-full bg-white transition-all duration-500"
                style={{ width: `${todayStats.pct}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-indigo-100">
              {todayStats.done} of {todayStats.total} tasks completed today
            </p>
          </div>

          {/* Nav Links */}
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition-all ${
                    active
                      ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </span>
                  <span
                    className={`rounded-lg px-2 py-0.5 text-xs ${
                      active
                        ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/30 dark:text-indigo-200'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Categories */}
          <div className="mt-6">
            <h3 className="mb-2 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Categories
            </h3>
            <div className="flex flex-wrap gap-1.5 px-2">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-xl px-2.5 py-1 text-xs font-semibold transition-colors ${
                    selectedCategory === cat
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-auto pt-6">
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200"
            >
              <Settings className="h-4 w-4 text-indigo-500" />
              Reminder Settings
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex min-w-0 flex-1 flex-col pb-24 md:pb-10">
          {/* Sticky Top Header */}
          <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-slate-50/85 px-4 py-3.5 backdrop-blur-xl dark:border-slate-800/70 dark:bg-slate-950/85 sm:px-6">
            <div className="flex items-center justify-between gap-3">
              {/* Mobile Brand + Title */}
              <div className="flex items-center gap-2.5 md:hidden">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/20">
                  <BellRing className="h-4 w-4" />
                </div>
                <div>
                  <h1 className="text-base font-extrabold leading-tight text-slate-900 dark:text-white">
                    Remindly
                  </h1>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {todayStats.done}/{todayStats.total} done today
                  </p>
                </div>
              </div>

              {/* Desktop View Title */}
              <div className="hidden md:block">
                <h2 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  {navItems.find((n) => n.id === activeView)?.label}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Day-before ({formatTime12h(settings.previousDayTime)}) &
                  morning ({formatTime12h(settings.sameDayMorningTime)})
                  reminders active
                </p>
              </div>

              {/* Right Controls */}
              <div className="flex items-center gap-2">
                {/* Notification Bell */}
                <button
                  type="button"
                  onClick={() => setIsNotificationsOpen(true)}
                  aria-label="Open notifications"
                  className="relative flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-600 shadow-xs transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                >
                  <Bell className="h-4 w-4" />
                  {activeReminders.length > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white shadow-sm">
                      {activeReminders.length}
                    </span>
                  )}
                </button>

                {/* Settings (Mobile) */}
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(true)}
                  aria-label="Reminder settings"
                  className="flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-600 shadow-xs transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 md:hidden"
                >
                  <Settings className="h-4 w-4" />
                </button>

                {/* Theme Toggle */}
                <button
                  type="button"
                  onClick={() =>
                    setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
                  }
                  aria-label="Toggle theme"
                  className="flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-600 shadow-xs transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                >
                  {theme === 'dark' ? (
                    <Sun className="h-4 w-4 text-amber-400" />
                  ) : (
                    <Moon className="h-4 w-4" />
                  )}
                </button>

                {/* Desktop Add Button */}
                <button
                  type="button"
                  onClick={() => {
                    setEditingTodo(null);
                    setIsTaskModalOpen(true);
                  }}
                  className="hidden items-center gap-2 rounded-2xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition-all hover:bg-indigo-700 active:scale-95 md:inline-flex"
                >
                  <Plus className="h-4 w-4" />
                  New Task
                </button>
              </div>
            </div>

            {/* Mobile Horizontal Filter Tabs */}
            <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1 md:hidden">
              {navItems.map((item) => {
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveView(item.id)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                      active
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800'
                    }`}
                  >
                    {item.label}
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                      }`}
                    >
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </header>

          <div className="mx-auto w-full max-w-3xl space-y-5 px-4 pt-5 sm:px-6">
            {/* Permission Prompt Banner */}
            {permissionState !== 'granted' && !bannerDismissed && (
              <div className="flex flex-col justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/80 p-4 dark:border-indigo-500/30 dark:bg-indigo-500/10 sm:flex-row sm:items-center">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white">
                    <BellRing className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      Enable Reminder Notifications
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Get alerted the day before or before 9:00 AM on your task
                      due date.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => setBannerDismissed(true)}
                    className="rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-white/60 dark:text-slate-400"
                  >
                    Later
                  </button>
                  <button
                    type="button"
                    onClick={requestNotificationPermission}
                    className="rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
                  >
                    Allow Alerts
                  </button>
                </div>
              </div>
            )}

            {/* Search & Quick Add */}
            <div className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search tasks, notes, or categories..."
                  className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 shadow-xs outline-none transition-all focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
                />
              </div>

              {/* Mobile Category Chips */}
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto md:hidden">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`shrink-0 rounded-xl px-3 py-1 text-xs font-semibold transition-colors ${
                      selectedCategory === cat
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Quick Add Card */}
              {activeView !== 'completed' && (
                <form
                  onSubmit={handleQuickAdd}
                  className="rounded-2xl border border-slate-200 bg-white p-2.5 shadow-xs focus-within:border-indigo-500 focus-within:ring-4 focus-within:ring-indigo-500/10 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={quickTitle}
                      onChange={(e) => setQuickTitle(e.target.value)}
                      placeholder="Add a task quickly..."
                      className="min-w-0 flex-1 bg-transparent px-2.5 py-1.5 text-sm font-medium text-slate-900 outline-none placeholder:text-slate-400 dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={!quickTitle.trim()}
                      className="shrink-0 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-indigo-700 disabled:opacity-40"
                    >
                      Add
                    </button>
                  </div>
                  <div className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 pt-2 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() =>
                        setQuickDateMode((m) =>
                          m === 'today' ? 'tomorrow' : 'today'
                        )
                      }
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                    >
                      <CalendarDays className="h-3 w-3 text-indigo-500" />
                      {quickDateMode === 'today' ? 'Due: Today' : 'Due: Tomorrow'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setQuickReminderMode((r) =>
                          r === 'same_day_before_9am'
                            ? 'previous_day'
                            : r === 'previous_day'
                              ? 'both'
                              : 'same_day_before_9am'
                        )
                      }
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-300"
                    >
                      <Bell className="h-3 w-3" />
                      {quickReminderMode === 'same_day_before_9am'
                        ? `Alert: Same day (${formatTime12h(settings.sameDayMorningTime)})`
                        : quickReminderMode === 'previous_day'
                          ? `Alert: Day before (${formatTime12h(settings.previousDayTime)})`
                          : 'Alert: Both'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTodo(null);
                        setIsTaskModalOpen(true);
                      }}
                      className="ml-auto shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300"
                    >
                      Custom time...
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Task Groups */}
            {groupedSections.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-200 bg-white/50 py-16 text-center dark:border-slate-800 dark:bg-slate-900/30">
                <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-500 dark:bg-indigo-500/15 dark:text-indigo-300">
                  <Sparkles className="h-7 w-7" />
                </div>
                <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                  No tasks here
                </h3>
                <p className="mt-1 max-w-xs text-xs text-slate-500 dark:text-slate-400">
                  Tap &ldquo;New Task&rdquo; to schedule a task with a
                  previous-day or before-9 AM reminder.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {groupedSections.map((group) => (
                  <section key={group.label}>
                    <div className="mb-2.5 flex items-center justify-between px-1">
                      <h3
                        className={`text-xs font-bold uppercase tracking-wider ${
                          group.label === 'Overdue'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {group.label}
                      </h3>
                      <span className="text-xs font-semibold text-slate-400">
                        {group.items.length}
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      {group.items.map((todo) => (
                        <TodoItem
                          key={todo.id}
                          todo={todo}
                          settings={settings}
                          onToggle={handleToggleTodo}
                          onEdit={(t) => {
                            setEditingTodo(t);
                            setIsTaskModalOpen(true);
                          }}
                          onDelete={handleDeleteTodo}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        style={{ paddingBottom: 'var(--safe-bottom)' }}
        className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-slate-200/80 bg-white/95 px-2 py-2 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/95 md:hidden"
      >
        <button
          type="button"
          onClick={() => setActiveView('today')}
          className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-semibold ${
            activeView === 'today'
              ? 'text-indigo-600 dark:text-indigo-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <CalendarDays className="h-5 w-5" />
          Today
        </button>

        <button
          type="button"
          onClick={() => setActiveView('all')}
          className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-semibold ${
            activeView === 'all'
              ? 'text-indigo-600 dark:text-indigo-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Inbox className="h-5 w-5" />
          All
        </button>

        <button
          type="button"
          onClick={() => {
            setEditingTodo(null);
            setIsTaskModalOpen(true);
          }}
          aria-label="Add new task"
          className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-500/35 transition-transform active:scale-90"
        >
          <Plus className="h-6 w-6" />
        </button>

        <button
          type="button"
          onClick={() => setIsNotificationsOpen(true)}
          className="relative flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400"
        >
          <Bell className="h-5 w-5" />
          Alerts
          {activeReminders.length > 0 && (
            <span className="absolute right-2 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
              {activeReminders.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setIsSettingsOpen(true)}
          className="flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400"
        >
          <Settings className="h-5 w-5" />
          Settings
        </button>
      </nav>

      {/* Live Reminder Toast */}
      {latestToast && (
        <div className="fixed bottom-20 left-4 right-4 z-50 mx-auto max-w-md animate-slide-up md:bottom-6 md:left-auto md:right-6">
          <div className="flex items-start gap-3 rounded-2xl border border-indigo-200 bg-white p-4 shadow-2xl dark:border-indigo-500/40 dark:bg-slate-900">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <BellRing className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                {latestToast.kind === 'previous_day'
                  ? 'Previous Day Reminder'
                  : 'Morning Reminder (Before 9 AM)'}
              </p>
              <p className="mt-0.5 truncate text-sm font-bold text-slate-900 dark:text-white">
                {latestToast.title}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Due {formatDueDateLabel(latestToast.dueDate)}
                {latestToast.dueTime
                  ? ` at ${formatTime12h(latestToast.dueTime)}`
                  : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={clearToast}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Modals */}
      <TaskModal
        isOpen={isTaskModalOpen}
        editingTodo={editingTodo}
        settings={settings}
        onClose={() => {
          setIsTaskModalOpen(false);
          setEditingTodo(null);
        }}
        onSave={handleSaveTask}
      />

      <ReminderSettingsModal
        isOpen={isSettingsOpen}
        settings={settings}
        channels={channels}
        pushSubscription={pushSubscription}
        permissionState={permissionState}
        onClose={() => setIsSettingsOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onUpdateChannels={handleUpdateChannels}
        onUpdatePushSubscription={setPushSubscription}
        onRequestPermission={requestNotificationPermission}
        onSendTest={sendTestNotification}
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
