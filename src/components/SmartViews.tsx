import React, { useState } from 'react';
import {
  Category,
  NotificationChannels,
  ReminderSettings,
  Todo,
  TriggeredReminder,
} from '../types/todo';
import {
  downloadTodoAsICS,
  formatDueDateLabel,
  formatTime12h,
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
  // Monday = 0 ... Sunday = 6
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
            Schedule &amp; smart reminder planner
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
                Agenda • {formatDueDateLabel(selectedDate)}
              </h2>
              <span className="font-label text-xs font-medium text-light-primary dark:text-dark-primary">
                {selectedTasks.length} scheduled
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
  const scheduledSlots = todos
    .filter((t) => !t.completed && t.reminderTiming !== 'none')
    .flatMap((t) =>
      getReminderSlotsForTodo(t, settings).map((slot) => ({
        todo: t,
        slot,
      }))
    )
    .sort((a, b) => a.slot.triggerAt.getTime() - b.slot.triggerAt.getTime());

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="font-label text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Custom times • Email, WhatsApp, SMS &amp; Web Push
          </p>
          <h1 className="font-headline text-3xl md:text-4xl font-bold tracking-tight">
            Smart reminders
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
              <span>Mark all read</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/80 font-label text-sm font-semibold"
          >
            <span className="material-symbols-outlined text-[18px]">tune</span>
            <span>Configure channels</span>
          </button>
          <button
            type="button"
            onClick={onNewTask}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container font-label text-sm font-semibold"
          >
            <span className="material-symbols-outlined text-[18px]">add_alert</span>
            <span>New reminder</span>
          </button>
        </div>
      </section>

      {/* Channel Status Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-xs font-medium text-light-on-surface-variant">
              In-App &amp; Push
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
              {permissionState === 'granted' ? 'Active' : 'Click Settings'}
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
            <span className="font-label text-xs text-light-on-surface-variant truncate max-w-[110px]">
              {channels.emailAddress || 'Not set'}
            </span>
          </div>
        </article>

        <article className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-xs font-medium text-light-on-surface-variant">
              WhatsApp Cloud
            </span>
            <span className="material-symbols-outlined text-[18px] text-light-tertiary dark:text-dark-tertiary">
              chat
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-headline text-xl font-semibold">
              {channels.whatsappEnabled ? 'On' : 'Off'}
            </span>
            <span className="font-label text-xs text-light-on-surface-variant truncate max-w-[110px]">
              {channels.whatsappNumber || 'Not set'}
            </span>
          </div>
        </article>

        <article className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-xs font-medium text-light-on-surface-variant">
              SMS Gateway
            </span>
            <span className="material-symbols-outlined text-[18px] text-light-secondary dark:text-dark-secondary">
              sms
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-headline text-xl font-semibold">
              {channels.smsEnabled ? 'On' : 'Off'}
            </span>
            <span className="font-label text-xs text-light-on-surface-variant truncate max-w-[110px]">
              {channels.smsNumber || 'Not set'}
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
            <span className="font-label text-xs text-light-on-surface-variant">
              Auto-cancels on completion
            </span>
          </header>

          {scheduledSlots.length === 0 ? (
            <p className="text-sm text-light-on-surface-variant py-8 text-center">
              No reminders scheduled yet. Create a task to add one.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {scheduledSlots.map(({ todo, slot }) => (
                <div
                  key={slot.key}
                  className="p-3.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/50 flex flex-col gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-title text-sm font-semibold">
                        {todo.title}
                      </span>
                      <span className="font-label text-xs text-light-on-surface-variant tabular-nums">
                        {slot.label} • Due {formatDueDateLabel(todo.dueDate)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadTodoAsICS(todo, settings)}
                      className="px-2.5 py-1 rounded-full bg-light-primary/10 text-light-primary dark:text-dark-primary font-label text-xs font-semibold hover:bg-light-primary/20"
                    >
                      + Calendar (.ics)
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>

        {/* Triggered / Active Alerts */}
        <article className="lg:col-span-5 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col gap-4">
          <header className="flex items-center justify-between">
            <h2 className="font-headline text-lg font-semibold">
              Triggered alerts
            </h2>
            <span className="font-label text-xs text-light-secondary dark:text-dark-secondary">
              {activeReminders.length} unread
            </span>
          </header>

          {activeReminders.length === 0 ? (
            <p className="text-sm text-light-on-surface-variant py-8 text-center">
              All caught up! No unread alerts.
            </p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {activeReminders.map((rem) => (
                <li
                  key={rem.key}
                  className="flex items-start justify-between gap-2 p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container"
                >
                  <div className="flex flex-col gap-0.5">
                    <span className="font-title text-sm font-semibold">
                      {rem.title}
                    </span>
                    <span className="font-label text-xs text-light-on-surface-variant">
                      Due {formatDueDateLabel(rem.dueDate)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDismissReminder(rem.key)}
                    className="text-xs font-semibold text-light-primary dark:text-dark-primary hover:underline"
                  >
                    Dismiss
                  </button>
                </li>
              ))}
            </ul>
          )}
        </article>
      </section>
    </div>
  );
};

/* ===================== ANALYTICS VIEW ===================== */
export const AnalyticsView: React.FC<{ todos: Todo[] }> = ({ todos }) => {
  const total = todos.length;
  const completed = todos.filter((t) => t.completed).length;
  const pending = total - completed;
  const overdue = todos.filter((t) => isOverdue(t)).length;
  const rate = total === 0 ? 0 : Math.round((completed / total) * 100);

  const categories: Category[] = ['Work', 'Personal', 'Health', 'Errands', 'Other'];

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-1">
        <p className="font-label text-xs font-medium text-light-on-surface-variant">
          Completion metrics &amp; category breakdown
        </p>
        <h1 className="font-headline text-3xl md:text-4xl font-bold tracking-tight">
          Productivity analytics
        </h1>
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
            Category statistics
          </h2>
          <div className="flex flex-col gap-3 tabular-nums">
            {categories.map((cat) => {
              const catAll = todos.filter((t) => t.category === cat);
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
                  <div className="h-2.5 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest overflow-hidden">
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
          <h2 className="font-headline text-lg font-semibold">
            Priority distribution
          </h2>
          <div className="grid grid-cols-3 gap-3 tabular-nums">
            <div className="p-3.5 rounded-lg bg-light-primary/10 dark:bg-dark-primary/15 flex flex-col gap-1">
              <span className="font-label text-xs font-semibold text-light-primary dark:text-dark-primary">
                High
              </span>
              <span className="font-headline text-2xl font-bold">
                {todos.filter((t) => t.priority === 'high').length}
              </span>
            </div>
            <div className="p-3.5 rounded-lg bg-light-secondary/10 dark:bg-dark-secondary/15 flex flex-col gap-1">
              <span className="font-label text-xs font-semibold text-light-secondary dark:text-dark-secondary">
                Medium
              </span>
              <span className="font-headline text-2xl font-bold">
                {todos.filter((t) => t.priority === 'medium').length}
              </span>
            </div>
            <div className="p-3.5 rounded-lg bg-light-tertiary/10 dark:bg-dark-tertiary/15 flex flex-col gap-1">
              <span className="font-label text-xs font-semibold text-light-tertiary dark:text-dark-tertiary">
                Low
              </span>
              <span className="font-headline text-2xl font-bold">
                {todos.filter((t) => t.priority === 'low').length}
              </span>
            </div>
          </div>
        </article>
      </section>
    </div>
  );
};

/* ===================== CATEGORIES VIEW ===================== */
export const CategoriesView: React.FC<{
  todos: Todo[];
  onSelectCategory: (cat: Category) => void;
}> = ({ todos, onSelectCategory }) => {
  const catMeta: {
    name: Category;
    icon: string;
    desc: string;
    accent: string;
  }[] = [
    {
      name: 'Work',
      icon: 'work',
      desc: 'Sprints, project milestones, and team deliverables.',
      accent: 'bg-light-primary/10 text-light-primary dark:text-dark-primary',
    },
    {
      name: 'Personal',
      icon: 'home',
      desc: 'Errands, renewals, and household reminders.',
      accent: 'bg-light-secondary/15 text-light-secondary dark:text-dark-secondary',
    },
    {
      name: 'Health',
      icon: 'favorite',
      desc: 'Workouts, checkups, and wellness routines.',
      accent: 'bg-light-tertiary/15 text-light-tertiary dark:text-dark-tertiary',
    },
    {
      name: 'Errands',
      icon: 'shopping_bag',
      desc: 'Groceries, pickups, and quick daily runs.',
      accent: 'bg-light-surface-container-high text-light-on-surface',
    },
    {
      name: 'Other',
      icon: 'folder_open',
      desc: 'Miscellaneous ideas and notes.',
      accent: 'bg-light-surface-container-high text-light-on-surface',
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-1">
        <p className="font-label text-xs font-medium text-light-on-surface-variant">
          Organize tasks by workspace list
        </p>
        <h1 className="font-headline text-3xl md:text-4xl font-bold tracking-tight">
          Categories
        </h1>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {catMeta.map((cat) => {
          const count = todos.filter(
            (t) => !t.completed && t.category === cat.name
          ).length;
          return (
            <button
              key={cat.name}
              type="button"
              onClick={() => onSelectCategory(cat.name)}
              className="text-left rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 hover:border-light-primary/50 p-5 flex flex-col justify-between gap-4 transition-colors"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <span
                    className={`w-10 h-10 rounded-lg flex items-center justify-center ${cat.accent}`}
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      {cat.icon}
                    </span>
                  </span>
                  <div>
                    <h2 className="font-headline text-lg font-semibold">
                      {cat.name}
                    </h2>
                    <span className="font-label text-xs text-light-on-surface-variant tabular-nums">
                      {count} active tasks
                    </span>
                  </div>
                </div>
              </div>
              <p className="font-body text-xs text-light-on-surface-variant">
                {cat.desc}
              </p>
            </button>
          );
        })}
      </section>
    </div>
  );
};

/* ===================== SETTINGS VIEW ===================== */
export const SettingsView: React.FC<{
  userId: string;
  settings: ReminderSettings;
  channels: NotificationChannels;
  pushSubscription: PushSubscription | null;
  permissionState: NotificationPermission;
  onUpdateUserId: (next: string) => void;
  onUpdateSettings: (next: ReminderSettings) => void;
  onUpdateChannels: (next: NotificationChannels) => void;
  onUpdatePushSubscription: (sub: PushSubscription | null) => void;
  onRequestPermission: () => Promise<NotificationPermission>;
  onSendLocalTest: () => void;
}> = ({
  userId,
  settings,
  channels,
  pushSubscription,
  permissionState,
  onUpdateUserId,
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
    const res = await sendBackendTestNotification({
      channels,
      pushSubscription,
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
            Notification channels, default reminder times &amp; preferences
          </p>
          <h1 className="font-headline text-3xl md:text-4xl font-bold tracking-tight">
            Account &amp; settings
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
        {/* Default Reminder Times */}
        <article className="lg:col-span-6 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col gap-4">
          <h2 className="font-headline text-lg font-semibold">
            Default reminder times
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-xs font-medium">
                Same day alert ({formatTime12h(settings.sameDayMorningTime)})
              </span>
              <input
                type="time"
                value={settings.sameDayMorningTime}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    sameDayMorningTime: e.target.value,
                  })
                }
                className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant px-3 py-2 text-sm font-semibold"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-xs font-medium">
                Previous day alert ({formatTime12h(settings.previousDayTime)})
              </span>
              <input
                type="time"
                value={settings.previousDayTime}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    previousDayTime: e.target.value,
                  })
                }
                className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant px-3 py-2 text-sm font-semibold"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-light-outline-variant/40">
            <span className="text-xs text-light-on-surface-variant">
              Browser permission: <strong className="capitalize">{permissionState}</strong>
            </span>
            <div className="flex gap-2">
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
          {pushMsg && (
            <p className="text-xs font-medium text-light-primary dark:text-dark-primary">
              {pushMsg}
            </p>
          )}
        </article>

        {/* Multi-Channel Delivery */}
        <article className="lg:col-span-6 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col gap-3">
          <h2 className="font-headline text-lg font-semibold">
            Background reminder channels
          </h2>

          <div className="p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-title text-sm font-semibold">
                  Google Calendar Highlight
                </span>
                <p className="text-[11px] text-light-on-surface-variant">
                  {isGoogleCalendarConnected()
                    ? 'Connected — new tasks auto-highlight on Google Calendar'
                    : hasGoogleClientId()
                      ? 'Connect once to auto-highlight every new task'
                      : 'Uses 1-click Google Calendar highlight button on new tasks'}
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
                WhatsApp Cloud API
              </span>
              <input
                type="checkbox"
                checked={channels.whatsappEnabled}
                onChange={(e) =>
                  onUpdateChannels({
                    ...channels,
                    whatsappEnabled: e.target.checked,
                  })
                }
                className="rounded text-light-primary"
              />
            </label>
            {channels.whatsappEnabled && (
              <input
                type="tel"
                value={channels.whatsappNumber}
                onChange={(e) =>
                  onUpdateChannels({
                    ...channels,
                    whatsappNumber: e.target.value,
                  })
                }
                placeholder="+919876543210"
                className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant px-3 py-1.5 text-xs"
              />
            )}
          </div>

          <div className="p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container flex flex-col gap-2">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="font-title text-sm font-semibold">
                SMS via Twilio
              </span>
              <input
                type="checkbox"
                checked={channels.smsEnabled}
                onChange={(e) =>
                  onUpdateChannels({
                    ...channels,
                    smsEnabled: e.target.checked,
                  })
                }
                className="rounded text-light-primary"
              />
            </label>
            {channels.smsEnabled && (
              <input
                type="tel"
                value={channels.smsNumber}
                onChange={(e) =>
                  onUpdateChannels({ ...channels, smsNumber: e.target.value })
                }
                placeholder="+919876543210"
                className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant px-3 py-1.5 text-xs"
              />
            )}
          </div>

          <div className="p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container flex flex-col gap-2">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="font-title text-sm font-semibold">
                Email Reminders (Resend)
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
        <article className="lg:col-span-12 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 p-5 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-lg font-semibold">
                Claude, ChatGPT &amp; Antigravity AI Integration
              </h2>
              <p className="text-xs text-light-on-surface-variant">
                Send prompts from any AI platform (e.g. &ldquo;Client meeting Eve 6 Pm&rdquo; or &ldquo;Daily standup 9:30 AM&rdquo;) directly into your SmartTodo list.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <label className="flex flex-col gap-1 p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container">
              <span className="font-label font-semibold">Your Sync ID (userId)</span>
              <input
                type="text"
                value={userId}
                onChange={(e) => onUpdateUserId(e.target.value)}
                className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high px-2.5 py-1.5 font-mono text-xs"
              />
            </label>
            <div className="flex flex-col gap-1 p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container">
              <span className="font-label font-semibold">Remote MCP URL (Claude / Antigravity)</span>
              <code className="break-all rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-high px-2 py-1.5 font-mono text-[11px]">
                https://remindly-todo-app.vercel.app/api/mcp
              </code>
            </div>
            <div className="flex flex-col gap-1 p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container">
              <span className="font-label font-semibold">ChatGPT Action OpenAPI URL</span>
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
