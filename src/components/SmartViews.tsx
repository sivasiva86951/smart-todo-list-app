import React, { useMemo, useState } from 'react';
import {
  Category,
  NotificationChannels,
  ReminderSettings,
  Todo,
  TriggeredReminder,
} from '../types/todo';
import {
  formatDueDateLabel,
  formatTime12h,
  getGoogleCalendarUrl,
  getReminderSlotsForTodo,
  getTodayISO,
  isOverdue,
  toLocalISODate,
} from '../utils/dateUtils';
import {
  sendBackendTestNotification,
  subscribeToWebPush,
  TestChannelResult,
} from '../utils/pushClient';
import {
  connectGoogleCalendar,
  hasGoogleClientId,
  isGoogleCalendarConnected,
} from '../utils/googleCalendar';

/* ===================== CALENDAR VIEW ===================== */
export const CalendarView: React.FC<{
  todos: Todo[];
  onNewTask: () => void;
  onEditTask: (todo: Todo) => void;
}> = ({ todos, onNewTask, onEditTask }) => {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const monthLabel = now.toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
  const todayISO = getTodayISO();

  const firstDay = new Date(year, month, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: { iso: string | null; dayNum: number | null }[] = [];
  for (let i = 0; i < startOffset; i++) cells.push({ iso: null, dayNum: null });
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = toLocalISODate(new Date(year, month, d));
    cells.push({ iso, dayNum: d });
  }

  const [selectedDate, setSelectedDate] = useState(todayISO);
  const selectedTasks = todos.filter((t) => t.dueDate === selectedDate);

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="font-label text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Monthly schedule
          </p>
          <h1 className="font-headline text-3xl md:text-4xl font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
            {monthLabel}
          </h1>
        </div>
        <button
          type="button"
          onClick={onNewTask}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container font-label text-sm font-semibold transition-colors"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          <span>Schedule task</span>
        </button>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <article className="lg:col-span-8 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-4 sm:p-5 flex flex-col gap-4">
          <div className="grid grid-cols-7 gap-1 text-center font-label text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant pb-2 border-b border-light-outline-variant/50 dark:border-dark-outline-variant/50">
            <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>
          </div>

          <div className="grid grid-cols-7 gap-1.5 tabular-nums">
            {cells.map((cell, idx) => {
              if (!cell.iso) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="min-h-14 sm:min-h-20 p-1.5 rounded-lg bg-light-surface-container-low/40 dark:bg-dark-surface-container/30"
                  />
                );
              }
              const dayTasks = todos.filter((t) => t.dueDate === cell.iso);
              const isToday = cell.iso === todayISO;
              const isSelected = cell.iso === selectedDate;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedDate(cell.iso!)}
                  className={`min-h-14 sm:min-h-20 p-1.5 sm:p-2 rounded-lg border text-left flex flex-col gap-1 transition-colors ${
                    isSelected
                      ? 'bg-light-primary/10 dark:bg-dark-primary/15 border-light-primary dark:border-dark-primary'
                      : isToday
                        ? 'bg-light-secondary/10 dark:bg-dark-secondary/15 border-light-secondary/50'
                        : 'bg-light-surface-container-low/70 dark:bg-dark-surface-container/60 border-light-outline-variant/40 dark:border-dark-outline-variant/40 hover:border-light-primary/40'
                  }`}
                >
                  <span
                    className={`font-label text-xs font-semibold ${
                      isToday
                        ? 'text-light-primary dark:text-dark-primary'
                        : 'text-light-on-surface dark:text-dark-on-surface'
                    }`}
                  >
                    {cell.dayNum}
                  </span>
                  <div className="flex sm:hidden flex-wrap gap-1">
                    {dayTasks.slice(0, 3).map((t) => (
                      <span
                        key={t.id}
                        className={`w-1.5 h-1.5 rounded-full ${
                          t.completed
                            ? 'bg-light-tertiary dark:bg-dark-tertiary'
                            : t.priority === 'high'
                              ? 'bg-light-error dark:bg-dark-error'
                              : 'bg-light-primary dark:bg-dark-primary'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="hidden sm:flex flex-col gap-1 w-full">
                    {dayTasks.slice(0, 2).map((t) => (
                      <span
                        key={t.id}
                        className={`truncate px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          t.completed
                            ? 'bg-light-tertiary/15 text-light-tertiary dark:text-dark-tertiary line-through'
                            : t.priority === 'high'
                              ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                              : 'bg-light-surface-container-high text-light-on-surface dark:bg-dark-surface-container-high dark:text-dark-on-surface'
                        }`}
                      >
                        {t.title}
                      </span>
                    ))}
                    {dayTasks.length > 2 && (
                      <span className="text-[10px] font-medium text-light-on-surface-variant">
                        +{dayTasks.length - 2} more
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </article>

        <aside className="lg:col-span-4 flex flex-col gap-4">
          <article className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-5 flex flex-col gap-4">
            <header className="flex items-center justify-between">
              <h2 className="font-headline text-lg font-semibold">
                {formatDueDateLabel(selectedDate)}
              </h2>
              <span className="font-label text-xs font-medium text-light-primary dark:text-dark-primary">
                {selectedTasks.length} tasks
              </span>
            </header>
            {selectedTasks.length === 0 ? (
              <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant py-6 text-center">
                No tasks scheduled for this date.
              </p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {selectedTasks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onEditTask(t)}
                    className="text-left p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container hover:border-light-primary/40 border border-transparent flex flex-col gap-1 transition-colors"
                  >
                    <span
                      className={`font-title text-sm font-semibold ${
                        t.completed ? 'line-through opacity-60' : ''
                      }`}
                    >
                      {t.title}
                    </span>
                    <span className="font-label text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {t.dueTime ? formatTime12h(t.dueTime) : 'All day'} •{' '}
                      {t.category}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </article>
        </aside>
      </section>
    </div>
  );
};

/* ===================== REMINDERS VIEW ===================== */
export const RemindersView: React.FC<{
  todos: Todo[];
  settings: ReminderSettings;
  channels: NotificationChannels;
  activeReminders: TriggeredReminder[];
  permissionState: NotificationPermission;
  onDismissReminder: (key: string) => void;
  onDismissAll: () => void;
  onNewTask: () => void;
  onOpenSettings: () => void;
}> = ({
  todos,
  settings,
  channels,
  activeReminders,
  permissionState,
  onDismissReminder,
  onDismissAll,
  onNewTask,
  onOpenSettings,
}) => {
  const [showAllQueue, setShowAllQueue] = useState(false);
  const [showAllAlerts, setShowAllAlerts] = useState(false);

  const scheduledSlots = todos
    .filter((t) => !t.completed && t.reminderTiming !== 'none')
    .flatMap((t) =>
      getReminderSlotsForTodo(t, settings).map((slot) => ({
        todo: t,
        slot,
      }))
    )
    .sort((a, b) => a.slot.triggerAt.getTime() - b.slot.triggerAt.getTime());

  const visibleQueue = showAllQueue
    ? scheduledSlots
    : scheduledSlots.slice(0, 5);
  const visibleAlerts = showAllAlerts
    ? activeReminders
    : activeReminders.slice(0, 5);

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="font-label text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Upcoming &amp; active task alerts
          </p>
          <h1 className="font-headline text-3xl md:text-4xl font-bold tracking-tight">
            Reminders
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {activeReminders.length > 0 && (
            <button
              type="button"
              onClick={onDismissAll}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/80 font-label text-sm font-semibold"
            >
              <span className="material-symbols-outlined text-[18px]">done_all</span>
              <span>Clear all</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/80 font-label text-sm font-semibold"
          >
            <span className="material-symbols-outlined text-[18px]">tune</span>
            <span>Settings</span>
          </button>
          <button
            type="button"
            onClick={onNewTask}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container font-label text-sm font-semibold"
          >
            <span className="material-symbols-outlined text-[18px]">add_alert</span>
            <span>New task</span>
          </button>
        </div>
      </section>

      {/* Channel Status Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <article className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-xs font-medium text-light-on-surface-variant">
              Browser &amp; Windows Alerts
            </span>
            <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary">
              notifications
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-headline text-xl font-semibold tabular-nums">
              {scheduledSlots.length}
            </span>
            <span className="font-label text-xs text-light-tertiary dark:text-dark-tertiary">
              {permissionState === 'granted' ? 'Active' : 'Enable in Settings'}
            </span>
          </div>
        </article>

        <article className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-xs font-medium text-light-on-surface-variant">
              Email Alerts
            </span>
            <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary">
              mail
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-headline text-xl font-semibold">
              {channels.emailEnabled ? 'On' : 'Off'}
            </span>
            <span className="font-label text-xs text-light-on-surface-variant truncate max-w-[180px]">
              {channels.emailAddress || 'Not set'}
            </span>
          </div>
        </article>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Scheduled Queue */}
        <article className="lg:col-span-7 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col gap-4">
          <header className="flex items-center justify-between">
            <h2 className="font-headline text-lg font-semibold">
              Scheduled reminder queue
            </h2>
            <span className="font-label text-xs text-light-on-surface-variant tabular-nums">
              {scheduledSlots.length} total
            </span>
          </header>

          {scheduledSlots.length === 0 ? (
            <p className="text-sm text-light-on-surface-variant py-8 text-center">
              No reminders scheduled yet.
            </p>
          ) : (
            <>
              <div className="flex flex-col gap-2.5">
                {visibleQueue.map(({ todo, slot }) => (
                  <div
                    key={slot.key}
                    className="p-3.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/50 flex items-start justify-between gap-2"
                  >
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="font-title text-sm font-semibold truncate">
                        {todo.title}
                      </span>
                      <span className="font-label text-xs text-light-on-surface-variant tabular-nums">
                        {slot.label} • {formatDueDateLabel(todo.dueDate)}
                      </span>
                    </div>
                    <a
                      href={getGoogleCalendarUrl(todo)}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 px-2.5 py-1 rounded-full bg-light-primary/10 text-light-primary dark:text-dark-primary font-label text-xs font-semibold hover:bg-light-primary/20"
                    >
                      + Google Calendar
                    </a>
                  </div>
                ))}
              </div>
              {scheduledSlots.length > 5 && (
                <button
                  type="button"
                  onClick={() => setShowAllQueue((v) => !v)}
                  className="w-full py-2 rounded-lg border border-light-outline-variant/70 font-label text-xs font-semibold text-light-primary dark:text-dark-primary hover:bg-light-surface-container-low transition-colors"
                >
                  {showAllQueue
                    ? 'View less'
                    : `View more (${scheduledSlots.length - 5} more)`}
                </button>
              )}
            </>
          )}
        </article>

        {/* Triggered / Active Alerts */}
        <article className="lg:col-span-5 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col gap-4">
          <header className="flex items-center justify-between">
            <h2 className="font-headline text-lg font-semibold">
              Triggered alerts
            </h2>
            <span className="font-label text-xs text-light-secondary dark:text-dark-secondary tabular-nums">
              {activeReminders.length} unread
            </span>
          </header>

          {activeReminders.length === 0 ? (
            <p className="text-sm text-light-on-surface-variant py-8 text-center">
              All caught up! No unread alerts.
            </p>
          ) : (
            <>
              <ul className="flex flex-col gap-2.5">
                {visibleAlerts.map((rem) => (
                  <li
                    key={rem.key}
                    className="flex items-start justify-between gap-2 p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container"
                  >
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="font-title text-sm font-semibold truncate">
                        {rem.title}
                      </span>
                      <span className="font-label text-xs text-light-on-surface-variant">
                        Due {formatDueDateLabel(rem.dueDate)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDismissReminder(rem.key)}
                      className="shrink-0 text-xs font-semibold text-light-primary dark:text-dark-primary hover:underline"
                    >
                      Dismiss
                    </button>
                  </li>
                ))}
              </ul>
              {activeReminders.length > 5 && (
                <button
                  type="button"
                  onClick={() => setShowAllAlerts((v) => !v)}
                  className="w-full py-2 rounded-lg border border-light-outline-variant/70 font-label text-xs font-semibold text-light-primary dark:text-dark-primary hover:bg-light-surface-container-low transition-colors"
                >
                  {showAllAlerts
                    ? 'View less'
                    : `View more (${activeReminders.length - 5} more)`}
                </button>
              )}
            </>
          )}
        </article>
      </section>
    </div>
  );
};

/* ===================== ANALYTICS VIEW ===================== */
export const AnalyticsView: React.FC<{
  todos: Todo[];
  categories: string[];
}> = ({ todos, categories }) => {
  const [datePreset, setDatePreset] = useState<
    'all' | 'today' | 'week' | 'month' | 'custom'
  >('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllReport, setShowAllReport] = useState(false);

  const todayISO = getTodayISO();

  const filteredTodos = useMemo(() => {
    const now = new Date();
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    const weekStartISO = toLocalISODate(weekStart);
    const monthPrefix = todayISO.slice(0, 7);

    return todos
      .filter((t) => {
        if (datePreset === 'today') return t.dueDate === todayISO;
        if (datePreset === 'week')
          return t.dueDate >= weekStartISO && t.dueDate <= todayISO;
        if (datePreset === 'month') return t.dueDate.startsWith(monthPrefix);
        if (datePreset === 'custom') {
          if (fromDate && t.dueDate < fromDate) return false;
          if (toDate && t.dueDate > toDate) return false;
        }
        return true;
      })
      .filter((t) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          t.title.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          t.priority.toLowerCase().includes(q)
        );
      });
  }, [todos, datePreset, fromDate, toDate, searchQuery, todayISO]);

  const total = filteredTodos.length;
  const completed = filteredTodos.filter((t) => t.completed).length;
  const pending = total - completed;
  const overdue = filteredTodos.filter((t) => isOverdue(t)).length;
  const rate = total === 0 ? 0 : Math.round((completed / total) * 100);

  const visibleReport = showAllReport
    ? filteredTodos
    : filteredTodos.slice(0, 5);

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-1">
        <p className="font-label text-xs font-medium text-light-on-surface-variant">
          Filter reports by date range or keyword
        </p>
        <h1 className="font-headline text-3xl md:text-4xl font-bold tracking-tight">
          Analytics &amp; Reports
        </h1>
      </section>

      {/* Date & Search Filter Bar */}
      <section className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-4 flex flex-col gap-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 flex items-center">
            <span className="material-symbols-outlined text-[18px] text-light-outline absolute left-3 pointer-events-none">
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search report tasks, categories, or priority..."
              className="w-full rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 pl-9 pr-3 py-2 text-sm outline-none focus:border-light-primary"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All Dates' },
                { id: 'today', label: 'Today' },
                { id: 'week', label: 'This Week' },
                { id: 'month', label: 'This Month' },
                { id: 'custom', label: 'Custom Range' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDatePreset(opt.id)}
                className={`px-3 py-1.5 rounded-lg font-label text-xs font-semibold transition-colors ${
                  datePreset === opt.id
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant hover:bg-light-surface-container-high'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {datePreset === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-light-outline-variant/40 text-xs">
            <label className="flex items-center gap-2 font-label font-semibold">
              <span>From:</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded-lg border border-light-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container px-2.5 py-1.5"
              />
            </label>
            <label className="flex items-center gap-2 font-label font-semibold">
              <span>To:</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded-lg border border-light-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container px-2.5 py-1.5"
              />
            </label>
          </div>
        )}
      </section>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col justify-between gap-1">
          <span className="font-label text-xs text-light-on-surface-variant">
            Completion rate
          </span>
          <p className="font-headline text-3xl font-bold text-light-tertiary dark:text-dark-tertiary tabular-nums">
            {rate}%
          </p>
        </article>
        <article className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col justify-between gap-1">
          <span className="font-label text-xs text-light-on-surface-variant">
            Completed tasks
          </span>
          <p className="font-headline text-3xl font-bold tabular-nums">
            {completed}
          </p>
        </article>
        <article className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col justify-between gap-1">
          <span className="font-label text-xs text-light-on-surface-variant">
            Pending tasks
          </span>
          <p className="font-headline text-3xl font-bold text-light-secondary dark:text-dark-secondary tabular-nums">
            {pending}
          </p>
        </article>
        <article className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col justify-between gap-1">
          <span className="font-label text-xs text-light-on-surface-variant">
            Overdue tasks
          </span>
          <p className="font-headline text-3xl font-bold text-light-error dark:text-dark-error tabular-nums">
            {overdue}
          </p>
        </article>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <article className="lg:col-span-6 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col gap-4">
          <h2 className="font-headline text-lg font-semibold">
            Category breakdown
          </h2>
          <div className="flex flex-col gap-3 tabular-nums">
            {categories.map((cat) => {
              const catAll = filteredTodos.filter((t) => t.category === cat);
              const catDone = catAll.filter((t) => t.completed).length;
              const pct =
                catAll.length === 0
                  ? 0
                  : Math.round((catDone / catAll.length) * 100);
              return (
                <div key={cat} className="flex flex-col gap-1">
                  <div className="flex justify-between text-xs font-medium">
                    <span>{cat}</span>
                    <span>
                      {catDone} / {catAll.length} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high overflow-hidden">
                    <div
                      className="h-full bg-light-primary dark:bg-dark-primary rounded-full transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </article>

        <article className="lg:col-span-6 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col gap-4">
          <header className="flex items-center justify-between">
            <h2 className="font-headline text-lg font-semibold">
              Report details
            </h2>
            <span className="font-label text-xs text-light-on-surface-variant tabular-nums">
              {filteredTodos.length} tasks
            </span>
          </header>
          {filteredTodos.length === 0 ? (
            <p className="text-sm text-light-on-surface-variant py-6 text-center">
              No tasks match this date/search filter.
            </p>
          ) : (
            <>
              <ul className="flex flex-col gap-2">
                {visibleReport.map((t) => (
                  <li
                    key={t.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container text-xs"
                  >
                    <div className="flex flex-col min-w-0">
                      <span
                        className={`font-semibold truncate ${
                          t.completed ? 'line-through opacity-60' : ''
                        }`}
                      >
                        {t.title}
                      </span>
                      <span className="text-[11px] text-light-on-surface-variant">
                        {formatDueDateLabel(t.dueDate)} • {t.category}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-full font-semibold capitalize ${
                        t.completed
                          ? 'bg-light-tertiary/15 text-light-tertiary dark:text-dark-tertiary'
                          : 'bg-light-primary/10 text-light-primary dark:text-dark-primary'
                      }`}
                    >
                      {t.completed ? 'Done' : t.priority}
                    </span>
                  </li>
                ))}
              </ul>
              {filteredTodos.length > 5 && (
                <button
                  type="button"
                  onClick={() => setShowAllReport((v) => !v)}
                  className="w-full py-2 rounded-lg border border-light-outline-variant/70 font-label text-xs font-semibold text-light-primary dark:text-dark-primary hover:bg-light-surface-container-low transition-colors"
                >
                  {showAllReport
                    ? 'View less'
                    : `View more (${filteredTodos.length - 5} more)`}
                </button>
              )}
            </>
          )}
        </article>
      </section>
    </div>
  );
};

/* ===================== CATEGORIES VIEW ===================== */
export const CategoriesView: React.FC<{
  todos: Todo[];
  categories: string[];
  onAddCategory: (name: string) => void;
  onDeleteCategory: (name: string) => void;
  onSelectCategory: (cat: Category) => void;
}> = ({
  todos,
  categories,
  onAddCategory,
  onDeleteCategory,
  onSelectCategory,
}) => {
  const [newCatName, setNewCatName] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCatName.trim();
    if (!clean) return;
    onAddCategory(clean);
    setNewCatName('');
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="font-label text-xs font-medium text-light-on-surface-variant">
            Create and manage your task categories
          </p>
          <h1 className="font-headline text-3xl md:text-4xl font-bold tracking-tight">
            Categories
          </h1>
        </div>

        <form onSubmit={handleAdd} className="flex items-center gap-2">
          <input
            type="text"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="New category name..."
            className="rounded-lg border border-light-outline-variant/70 bg-light-surface-container-lowest dark:bg-dark-surface-container px-3.5 py-2 text-sm outline-none focus:border-light-primary"
          />
          <button
            type="submit"
            disabled={!newCatName.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-sm font-semibold disabled:opacity-40"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            <span>Add</span>
          </button>
        </form>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
        {categories.map((cat) => {
          const count = todos.filter(
            (t) => !t.completed && t.category === cat
          ).length;
          return (
            <div
              key={cat}
              className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 hover:border-light-primary/50 p-5 flex items-center justify-between gap-3 transition-colors"
            >
              <button
                type="button"
                onClick={() => onSelectCategory(cat)}
                className="flex items-center gap-3 text-left flex-1 min-w-0"
              >
                <span className="w-10 h-10 rounded-lg bg-light-primary/10 text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]">
                    folder_open
                  </span>
                </span>
                <div className="min-w-0">
                  <h2 className="font-headline text-base font-semibold truncate">
                    {cat}
                  </h2>
                  <span className="font-label text-xs text-light-on-surface-variant tabular-nums">
                    {count} active tasks
                  </span>
                </div>
              </button>
              {categories.length > 1 && (
                <button
                  type="button"
                  onClick={() => onDeleteCategory(cat)}
                  title={`Remove ${cat}`}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-light-on-surface-variant hover:text-light-error hover:bg-light-error-container/30 transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    delete
                  </span>
                </button>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
};

/* ===================== SETTINGS VIEW ===================== */
export const SettingsView: React.FC<{
  userId: string;
  todos: Todo[];
  settings: ReminderSettings;
  channels: NotificationChannels;
  pushSubscription: PushSubscription | null;
  permissionState: NotificationPermission;
  onUpdateSettings: (next: ReminderSettings) => void;
  onUpdateChannels: (next: NotificationChannels) => void;
  onUpdatePushSubscription: (sub: PushSubscription | null) => void;
  onRequestPermission: () => Promise<NotificationPermission>;
  onSendLocalTest: () => void;
}> = ({
  userId,
  todos,
  settings,
  channels,
  pushSubscription,
  permissionState,
  onUpdateSettings,
  onUpdateChannels,
  onUpdatePushSubscription,
  onRequestPermission,
  onSendLocalTest,
}) => {
  const [pushMsg, setPushMsg] = useState<string | null>(null);
  const [gcalMsg, setGcalMsg] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [results, setResults] = useState<TestChannelResult[] | null>(null);

  const handleSubscribe = async () => {
    setPushMsg(null);
    const { subscription, error } = await subscribeToWebPush();
    if (subscription) {
      onUpdatePushSubscription(subscription);
      onUpdateChannels({ ...channels, webPushEnabled: true });
      setPushMsg('Subscribed this device for background Web Push!');
    } else {
      setPushMsg(error || 'Unable to subscribe.');
    }
  };

  const handleTestAll = async () => {
    setTesting(true);
    setResults(null);
    const activeTask = todos.find((t) => !t.completed) || todos[0];
    const res = await sendBackendTestNotification({
      channels,
      pushSubscription,
      task: activeTask
        ? {
            title: activeTask.title,
            dueDate: activeTask.dueDate,
            dueTime: activeTask.dueTime,
            category: activeTask.category,
            priority: activeTask.priority,
            notes: activeTask.notes,
            dailyRepeat: activeTask.dailyRepeat,
          }
        : undefined,
    });
    setTesting(false);
    if (res.results.length > 0) {
      setResults(res.results);
    } else if (res.error) {
      setResults([{ channel: 'email', status: 'error', detail: res.error }]);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="font-label text-xs font-medium text-light-on-surface-variant">
            Notification channels &amp; preferences
          </p>
          <h1 className="font-headline text-3xl md:text-4xl font-bold tracking-tight">
            Settings
          </h1>
        </div>
        <button
          type="button"
          onClick={handleTestAll}
          disabled={testing}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container font-label text-sm font-semibold disabled:opacity-50"
        >
          <span className="material-symbols-outlined text-[18px]">send</span>
          <span>{testing ? 'Sending test...' : 'Test all enabled channels'}</span>
        </button>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Browser & Windows Push */}
        <article className="lg:col-span-6 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col gap-4">
          <h2 className="font-headline text-lg font-semibold">
            Browser &amp; Windows Alerts
          </h2>
          <p className="text-xs text-light-on-surface-variant">
            Default alerts fire <strong>10 min</strong> and <strong>5 min</strong> before any task starts (customizable per task).
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-light-outline-variant/40">
            <span className="text-xs text-light-on-surface-variant">
              Permission: <strong className="capitalize">{permissionState}</strong>
            </span>
            <div className="flex flex-wrap gap-2">
              {permissionState !== 'granted' && (
                <button
                  type="button"
                  onClick={onRequestPermission}
                  className="px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary text-xs font-semibold"
                >
                  Allow Browser Alerts
                </button>
              )}
              <button
                type="button"
                onClick={handleSubscribe}
                className="px-3 py-1.5 rounded-lg bg-light-tertiary text-light-on-tertiary text-xs font-semibold"
              >
                {pushSubscription ? 'Web Push Active' : 'Enable Web Push'}
              </button>
              <button
                type="button"
                onClick={onSendLocalTest}
                className="px-3 py-1.5 rounded-lg border border-light-outline-variant text-xs font-semibold"
              >
                Test Local
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-light-outline-variant/40">
            <span className="text-xs font-semibold">Reminder Sound Chime</span>
            <input
              type="checkbox"
              checked={settings.soundEnabled}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  soundEnabled: e.target.checked,
                })
              }
              className="rounded text-light-primary"
            />
          </div>

          {pushMsg && (
            <p className="text-xs font-medium text-light-primary dark:text-dark-primary">
              {pushMsg}
            </p>
          )}
        </article>

        {/* Email & Google Calendar */}
        <article className="lg:col-span-6 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col gap-3">
          <h2 className="font-headline text-lg font-semibold">
            Email &amp; Google Calendar
          </h2>

          <div className="p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-title text-sm font-semibold">
                  Google Calendar Highlight
                </span>
                <p className="text-[11px] text-light-on-surface-variant">
                  {isGoogleCalendarConnected()
                    ? 'Connected — new tasks auto-highlight'
                    : hasGoogleClientId()
                      ? 'Connect once to auto-highlight every new task'
                      : 'Uses 1-click Google Calendar highlight button'}
                </p>
              </div>
              {hasGoogleClientId() && (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await connectGoogleCalendar();
                    setGcalMsg(
                      res.ok
                        ? 'Google Calendar connected!'
                        : res.error || 'Failed to connect'
                    );
                  }}
                  className="px-3 py-1 rounded-lg bg-light-primary text-light-on-primary text-xs font-semibold"
                >
                  {isGoogleCalendarConnected() ? 'Connected' : 'Connect'}
                </button>
              )}
            </div>
            {gcalMsg && (
              <p className="text-xs font-medium text-light-primary dark:text-dark-primary">
                {gcalMsg}
              </p>
            )}
          </div>

          <div className="p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container flex flex-col gap-2">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="font-title text-sm font-semibold">
                Email Reminders
              </span>
              <input
                type="checkbox"
                checked={channels.emailEnabled}
                onChange={(e) =>
                  onUpdateChannels({
                    ...channels,
                    emailEnabled: e.target.checked,
                  })
                }
                className="rounded text-light-primary"
              />
            </label>
            {channels.emailEnabled && (
              <input
                type="email"
                value={channels.emailAddress}
                onChange={(e) =>
                  onUpdateChannels({
                    ...channels,
                    emailAddress: e.target.value,
                  })
                }
                placeholder="you@example.com"
                className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant px-3 py-1.5 text-xs"
              />
            )}
          </div>

          {results && (
            <div className="rounded-lg border border-light-outline-variant/60 p-3 text-xs space-y-1">
              {results.map((r) => (
                <div key={r.channel} className="flex justify-between gap-2">
                  <span className="font-semibold capitalize">{r.channel}</span>
                  <span>
                    {r.status}
                    {r.detail ? ` (${r.detail})` : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </article>

        {/* AI Platforms & MCP Integration */}
        <article className="lg:col-span-12 rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-lg font-semibold">
                AI, Cloud Storage &amp; Sync Settings
              </h2>
              <p className="text-xs text-light-on-surface-variant">
                Use your Sync ID to connect Claude, ChatGPT, or Antigravity. Non-daily tasks older than 7 days are auto-deleted.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-light-primary/10 dark:bg-dark-primary/15 px-3 py-1 text-[11px] font-semibold text-light-primary dark:text-dark-primary">
              <span className="material-symbols-outlined text-[14px]">cloud_done</span>
              Firebase Firestore Ready • 7-Day Auto-Cleanup
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="flex flex-col gap-1.5 p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container">
              <div className="flex items-center justify-between">
                <span className="font-label font-semibold">Your Sync ID</span>
                <span className="text-[11px] font-medium text-light-on-surface-variant">
                  Locked to Email
                </span>
              </div>
              <input
                type="text"
                value={userId}
                readOnly
                disabled
                title="Sync ID is locked to your account email"
                className="rounded-lg border border-light-outline-variant bg-light-surface-container dark:bg-dark-surface-container-high px-2.5 py-1.5 font-mono text-xs text-light-on-surface-variant cursor-not-allowed opacity-85"
              />
            </div>
            <div className="flex flex-col gap-1 p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container">
              <span className="font-label font-semibold">Remote MCP URL</span>
              <code className="break-all rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-high px-2 py-1.5 font-mono text-[11px]">
                https://remindly-todo-app.vercel.app/api/mcp
              </code>
            </div>
            <div className="flex flex-col gap-1 p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container">
              <span className="font-label font-semibold">OpenAPI URL</span>
              <code className="break-all rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-high px-2 py-1.5 font-mono text-[11px]">
                https://remindly-todo-app.vercel.app/openapi.json
              </code>
            </div>
          </div>
        </article>
      </section>
    </div>
  );
};
