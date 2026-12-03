import React, { useEffect, useState } from 'react';
import { Bell, Calendar, Clock, Sliders, X } from 'lucide-react';
import {
  Category,
  CustomReminderConfig,
  Priority,
  ReminderSettings,
  ReminderTiming,
  Todo,
} from '../types/todo';
import {
  formatTime12h,
  getTodayISO,
  getTomorrowISO,
  toLocalISODate,
} from '../utils/dateUtils';

interface TaskModalProps {
  isOpen: boolean;
  editingTodo: Todo | null;
  settings: ReminderSettings;
  onClose: () => void;
  onSave: (data: Omit<Todo, 'id' | 'createdAt' | 'completed'>) => void;
}

const CATEGORIES: Category[] = ['Work', 'Personal', 'Health', 'Errands', 'Other'];
const PRIORITIES: Priority[] = ['low', 'medium', 'high'];

export const TaskModal: React.FC<TaskModalProps> = ({
  isOpen,
  editingTodo,
  settings,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [dueDate, setDueDate] = useState(getTodayISO());
  const [dueTime, setDueTime] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [category, setCategory] = useState<Category>('Personal');
  const [reminderTiming, setReminderTiming] =
    useState<ReminderTiming>('same_day_before_9am');

  const [customReminder, setCustomReminder] = useState<CustomReminderConfig>({
    previousDayEnabled: false,
    previousDayTime: settings.previousDayTime,
    sameDayEnabled: true,
    sameDayTime: settings.sameDayMorningTime,
    exactEnabled: false,
    exactDate: getTodayISO(),
    exactTime: '09:00',
  });

  useEffect(() => {
    if (editingTodo) {
      setTitle(editingTodo.title);
      setNotes(editingTodo.notes || '');
      setDueDate(editingTodo.dueDate || getTodayISO());
      setDueTime(editingTodo.dueTime || '');
      setPriority(editingTodo.priority);
      setCategory(editingTodo.category);
      setReminderTiming(editingTodo.reminderTiming);

      if (editingTodo.customReminder) {
        setCustomReminder(editingTodo.customReminder);
      } else {
        setCustomReminder({
          previousDayEnabled:
            editingTodo.reminderTiming === 'previous_day' ||
            editingTodo.reminderTiming === 'both',
          previousDayTime: settings.previousDayTime,
          sameDayEnabled:
            editingTodo.reminderTiming === 'same_day_before_9am' ||
            editingTodo.reminderTiming === 'both',
          sameDayTime: settings.sameDayMorningTime,
          exactEnabled: false,
          exactDate: editingTodo.dueDate || getTodayISO(),
          exactTime: '09:00',
        });
      }
    } else {
      setTitle('');
      setNotes('');
      setDueDate(getTodayISO());
      setDueTime('');
      setPriority('medium');
      setCategory('Personal');
      setReminderTiming('same_day_before_9am');
      setCustomReminder({
        previousDayEnabled: false,
        previousDayTime: settings.previousDayTime,
        sameDayEnabled: true,
        sameDayTime: settings.sameDayMorningTime,
        exactEnabled: false,
        exactDate: getTodayISO(),
        exactTime: '09:00',
      });
    }
  }, [editingTodo, isOpen, settings]);

  if (!isOpen) return null;

  const setNextWeek = () => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    setDueDate(toLocalISODate(d));
  };

  const selectPreset = (preset: ReminderTiming) => {
    setReminderTiming(preset);
    if (preset === 'none') {
      setCustomReminder((prev) => ({
        ...prev,
        previousDayEnabled: false,
        sameDayEnabled: false,
        exactEnabled: false,
      }));
    } else if (preset === 'same_day_before_9am') {
      setCustomReminder((prev) => ({
        ...prev,
        previousDayEnabled: false,
        sameDayEnabled: true,
        sameDayTime: settings.sameDayMorningTime,
        exactEnabled: false,
      }));
    } else if (preset === 'previous_day') {
      setCustomReminder((prev) => ({
        ...prev,
        previousDayEnabled: true,
        previousDayTime: settings.previousDayTime,
        sameDayEnabled: false,
        exactEnabled: false,
      }));
    } else if (preset === 'both') {
      setCustomReminder((prev) => ({
        ...prev,
        previousDayEnabled: true,
        previousDayTime: settings.previousDayTime,
        sameDayEnabled: true,
        sameDayTime: settings.sameDayMorningTime,
        exactEnabled: false,
      }));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const anyEnabled =
      customReminder.previousDayEnabled ||
      customReminder.sameDayEnabled ||
      customReminder.exactEnabled;

    onSave({
      title: title.trim(),
      notes: notes.trim() || undefined,
      dueDate,
      dueTime: dueTime || undefined,
      priority,
      category,
      reminderTiming: anyEnabled ? reminderTiming : 'none',
      customReminder: anyEnabled ? customReminder : undefined,
    });
    onClose();
  };

  const presets: { value: ReminderTiming; label: string }[] = [
    { value: 'same_day_before_9am', label: `Same Day (${formatTime12h(settings.sameDayMorningTime)})` },
    { value: 'previous_day', label: `Day Before (${formatTime12h(settings.previousDayTime)})` },
    { value: 'both', label: 'Both' },
    { value: 'custom', label: 'Custom Times' },
    { value: 'none', label: 'Off' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-xs sm:items-center sm:p-4">
      <div
        className="animate-slide-up sm:animate-fade-scale max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-slate-900 sm:max-w-lg sm:rounded-3xl sm:p-6"
        role="dialog"
        aria-modal="true"
      >
        {/* Mobile drag handle */}
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-200 dark:bg-slate-700 sm:hidden" />

        <div className="flex items-center justify-between pb-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {editingTodo ? 'Edit Task' : 'New Task'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Title */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Task Title
            </label>
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What needs to get done?"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-900 outline-none transition-all focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-800/70 dark:text-white dark:focus:border-indigo-400 dark:focus:bg-slate-800"
            />
          </div>

          {/* Notes */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add details, links, or checklist items..."
              className="w-full resize-none rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 outline-none transition-all focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-800/70 dark:text-white dark:focus:border-indigo-400 dark:focus:bg-slate-800"
            />
          </div>

          {/* Date & Time */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Due Date & Time
              </label>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setDueDate(getTodayISO())}
                  className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                    dueDate === getTodayISO()
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setDueDate(getTomorrowISO())}
                  className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                    dueDate === getTomorrowISO()
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  Tomorrow
                </button>
                <button
                  type="button"
                  onClick={setNextWeek}
                  className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                >
                  +7 Days
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="relative">
                <Calendar className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm font-medium text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-white"
                />
              </div>
              <div className="relative">
                <Clock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="time"
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm font-medium text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* Priority & Category */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Priority
              </label>
              <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800">
                {PRIORITIES.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={`rounded-xl py-2 text-xs font-semibold capitalize transition-all ${
                      priority === p
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                        : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as Category)}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Reminder Timing + Per-Task Custom Time Controls */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
            <label className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Bell className="h-3.5 w-3.5 text-indigo-500" />
              Reminder Notification Time
            </label>

            {/* Quick Presets */}
            <div className="flex flex-wrap gap-1.5">
              {presets.map((p) => {
                const active = reminderTiming === p.value;
                return (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => selectPreset(p.value)}
                    className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-all ${
                      active
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            {/* Granular Custom Time Controls */}
            {reminderTiming !== 'none' && (
              <div className="mt-3 space-y-2.5 border-t border-slate-200/80 pt-3 dark:border-slate-700/70">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={customReminder.sameDayEnabled}
                      onChange={(e) => {
                        setReminderTiming('custom');
                        setCustomReminder((prev) => ({
                          ...prev,
                          sameDayEnabled: e.target.checked,
                        }));
                      }}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    Same Day Alert
                  </label>
                  <input
                    type="time"
                    disabled={!customReminder.sameDayEnabled}
                    value={customReminder.sameDayTime}
                    onChange={(e) => {
                      setReminderTiming('custom');
                      setCustomReminder((prev) => ({
                        ...prev,
                        sameDayTime: e.target.value,
                      }));
                    }}
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={customReminder.previousDayEnabled}
                      onChange={(e) => {
                        setReminderTiming('custom');
                        setCustomReminder((prev) => ({
                          ...prev,
                          previousDayEnabled: e.target.checked,
                        }));
                      }}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    Previous Day Alert
                  </label>
                  <input
                    type="time"
                    disabled={!customReminder.previousDayEnabled}
                    value={customReminder.previousDayTime}
                    onChange={(e) => {
                      setReminderTiming('custom');
                      setCustomReminder((prev) => ({
                        ...prev,
                        previousDayTime: e.target.value,
                      }));
                    }}
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={Boolean(customReminder.exactEnabled)}
                      onChange={(e) => {
                        setReminderTiming('custom');
                        setCustomReminder((prev) => ({
                          ...prev,
                          exactEnabled: e.target.checked,
                          exactDate: prev.exactDate || dueDate,
                          exactTime: prev.exactTime || '09:00',
                        }));
                      }}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <Sliders className="h-3.5 w-3.5 text-indigo-500" />
                    Exact Custom Date & Time
                  </label>
                  {customReminder.exactEnabled && (
                    <div className="grid grid-cols-2 gap-2 pl-6">
                      <input
                        type="date"
                        value={customReminder.exactDate || dueDate}
                        onChange={(e) => {
                          setReminderTiming('custom');
                          setCustomReminder((prev) => ({
                            ...prev,
                            exactDate: e.target.value,
                          }));
                        }}
                        className="rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                      <input
                        type="time"
                        value={customReminder.exactTime || '09:00'}
                        onChange={(e) => {
                          setReminderTiming('custom');
                          setCustomReminder((prev) => ({
                            ...prev,
                            exactTime: e.target.value,
                          }));
                        }}
                        className="rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Submit */}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-2xl border border-slate-200 py-3 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 rounded-2xl bg-indigo-600 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition-all hover:bg-indigo-700 active:scale-[0.98]"
            >
              {editingTodo ? 'Save Changes' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
