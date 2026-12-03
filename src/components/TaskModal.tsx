import React, { useEffect, useState } from 'react';
import {
  Category,
  CustomReminderConfig,
  Priority,
  ReminderSettings,
  ReminderTiming,
  Todo,
} from '../types/todo';
import {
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
  const [category, setCategory] = useState<Category>('Work');
  const [dailyRepeat, setDailyRepeat] = useState(false);
  const [reminderTiming, setReminderTiming] =
    useState<ReminderTiming>('custom');

  const [customReminder, setCustomReminder] = useState<CustomReminderConfig>({
    previousDayEnabled: false,
    previousDayTime: settings.previousDayTime,
    sameDayEnabled: false,
    sameDayTime: settings.sameDayMorningTime,
    oneHourBefore: false,
    halfHourBefore: false,
    tenMinBefore: true,
    fiveMinBefore: true,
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
      setDailyRepeat(Boolean(editingTodo.dailyRepeat));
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
      setCategory('Work');
      setDailyRepeat(false);
      setReminderTiming('custom');
      setCustomReminder({
        previousDayEnabled: false,
        previousDayTime: settings.previousDayTime,
        sameDayEnabled: false,
        sameDayTime: settings.sameDayMorningTime,
        oneHourBefore: false,
        halfHourBefore: false,
        tenMinBefore: true,
        fiveMinBefore: true,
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
      customReminder.oneHourBefore ||
      customReminder.halfHourBefore ||
      customReminder.tenMinBefore ||
      customReminder.fiveMinBefore ||
      Boolean(
        customReminder.customMinutesBefore &&
          customReminder.customMinutesBefore > 0
      ) ||
      customReminder.exactEnabled;

    onSave({
      title: title.trim(),
      notes: notes.trim() || undefined,
      dueDate,
      dueTime: dueTime || undefined,
      priority,
      category,
      dailyRepeat,
      reminderTiming: anyEnabled ? reminderTiming : 'none',
      customReminder: anyEnabled ? customReminder : undefined,
    });
    onClose();
  };

  const presets: { value: ReminderTiming; label: string }[] = [
    { value: 'custom', label: '10m & 5m Before (Default)' },
    { value: 'none', label: 'Off' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4">
      <div
        className="animate-slide-up max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 p-5 shadow-2xl sm:max-w-lg sm:rounded-2xl sm:p-6"
        role="dialog"
        aria-modal="true"
      >
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-light-outline-variant/60 dark:bg-dark-outline-variant/60 sm:hidden" />

        <div className="flex items-center justify-between pb-4">
          <h2 className="font-headline text-xl font-bold text-light-on-surface dark:text-dark-on-surface">
            {editingTodo ? 'Edit Task' : 'New Task'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Title */}
          <div>
            <label className="mb-1.5 block font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Task Title
            </label>
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What needs to get done?"
              className="w-full rounded-xl border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container px-4 py-3 font-body text-sm font-medium text-light-on-surface dark:text-dark-on-surface outline-none focus:border-light-primary dark:focus:border-dark-primary"
            />
          </div>

          {/* Notes */}
          <div>
            <label className="mb-1.5 block font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add details, links, or checklist items..."
              className="w-full resize-none rounded-xl border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container px-4 py-2.5 font-body text-sm text-light-on-surface dark:text-dark-on-surface outline-none focus:border-light-primary dark:focus:border-dark-primary"
            />
          </div>

          {/* Date & Time */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Due Date &amp; Time
              </label>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setDueDate(getTodayISO())}
                  className={`rounded-lg px-2.5 py-0.5 font-label text-[11px] font-semibold transition-colors ${
                    dueDate === getTodayISO()
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                      : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setDueDate(getTomorrowISO())}
                  className={`rounded-lg px-2.5 py-0.5 font-label text-[11px] font-semibold transition-colors ${
                    dueDate === getTomorrowISO()
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                      : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  Tomorrow
                </button>
                <button
                  type="button"
                  onClick={setNextWeek}
                  className="rounded-lg bg-light-surface-container dark:bg-dark-surface-container px-2.5 py-0.5 font-label text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant"
                >
                  +7 Days
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-xl border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-2.5 text-sm font-medium outline-none focus:border-light-primary"
              />
              <input
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="w-full rounded-xl border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-2.5 text-sm font-medium outline-none focus:border-light-primary"
              />
            </div>
          </div>

          {/* Priority & Category */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Priority
              </label>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-light-surface-container dark:bg-dark-surface-container p-1">
                {PRIORITIES.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={`rounded-lg py-2 font-label text-xs font-semibold capitalize transition-all ${
                      priority === p
                        ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-xs'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as Category)}
                className="w-full rounded-xl border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container px-3.5 py-2.5 text-sm font-medium outline-none focus:border-light-primary"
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
          <div className="rounded-xl border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low/70 dark:bg-dark-surface-container/60 p-3.5">
            <label className="mb-2 flex items-center gap-1.5 font-label text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary">
                notifications_active
              </span>
              Reminder Notification Time
            </label>

            <div className="flex flex-wrap gap-1.5">
              {presets.map((p) => {
                const active = reminderTiming === p.value;
                return (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => selectPreset(p.value)}
                    className={`rounded-lg px-2.5 py-1.5 font-label text-xs font-semibold transition-all ${
                      active
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                        : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant/60'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            {reminderTiming !== 'none' && (
              <div className="mt-3 space-y-2.5 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50 pt-3">
                <label className="flex cursor-pointer items-center justify-between gap-2 font-label text-xs font-semibold">
                  <span>Repeat Daily</span>
                  <input
                    type="checkbox"
                    checked={dailyRepeat}
                    onChange={(e) => setDailyRepeat(e.target.checked)}
                    className="h-4 w-4 rounded text-light-primary"
                  />
                </label>

                <div className="flex flex-wrap gap-3">
                  <label className="flex cursor-pointer items-center gap-2 font-label text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={Boolean(customReminder.oneHourBefore)}
                      onChange={(e) => {
                        setReminderTiming('custom');
                        setCustomReminder((prev) => ({
                          ...prev,
                          oneHourBefore: e.target.checked,
                        }));
                      }}
                      className="h-4 w-4 rounded text-light-primary"
                    />
                    1 hr before due time
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 font-label text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={Boolean(customReminder.halfHourBefore)}
                      onChange={(e) => {
                        setReminderTiming('custom');
                        setCustomReminder((prev) => ({
                          ...prev,
                          halfHourBefore: e.target.checked,
                        }));
                      }}
                      className="h-4 w-4 rounded text-light-primary"
                    />
                    30 min before due time
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 font-label text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={Boolean(customReminder.tenMinBefore)}
                      onChange={(e) => {
                        setReminderTiming('custom');
                        setCustomReminder((prev) => ({
                          ...prev,
                          tenMinBefore: e.target.checked,
                        }));
                      }}
                      className="h-4 w-4 rounded text-light-primary"
                    />
                    10 min before
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 font-label text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={Boolean(customReminder.fiveMinBefore)}
                      onChange={(e) => {
                        setReminderTiming('custom');
                        setCustomReminder((prev) => ({
                          ...prev,
                          fiveMinBefore: e.target.checked,
                        }));
                      }}
                      className="h-4 w-4 rounded text-light-primary"
                    />
                    5 min before
                  </label>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-xs font-semibold">
                    Extra Custom Minutes Before
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={1440}
                      placeholder="e.g. 15"
                      value={customReminder.customMinutesBefore || ''}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setReminderTiming('custom');
                        setCustomReminder((prev) => ({
                          ...prev,
                          customMinutesBefore: val > 0 ? val : undefined,
                        }));
                      }}
                      className="w-20 rounded-lg border border-light-outline-variant/70 bg-light-surface-container-lowest dark:bg-dark-surface-container-high px-2.5 py-1 text-xs font-semibold"
                    />
                    <span className="text-[11px] text-light-on-surface-variant">
                      min
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label className="flex cursor-pointer items-center gap-2 font-label text-xs font-semibold">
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
                      className="h-4 w-4 rounded text-light-primary"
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
                    className="rounded-lg border border-light-outline-variant/70 bg-light-surface-container-lowest dark:bg-dark-surface-container-high px-2.5 py-1 text-xs font-semibold disabled:opacity-40"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label className="flex cursor-pointer items-center gap-2 font-label text-xs font-semibold">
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
                      className="h-4 w-4 rounded text-light-primary"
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
                    className="rounded-lg border border-light-outline-variant/70 bg-light-surface-container-lowest dark:bg-dark-surface-container-high px-2.5 py-1 text-xs font-semibold disabled:opacity-40"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="flex cursor-pointer items-center gap-2 font-label text-xs font-semibold">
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
                      className="h-4 w-4 rounded text-light-primary"
                    />
                    Exact Custom Date &amp; Time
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
                        className="rounded-lg border border-light-outline-variant/70 bg-light-surface-container-lowest dark:bg-dark-surface-container-high px-2.5 py-1 text-xs font-semibold"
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
                        className="rounded-lg border border-light-outline-variant/70 bg-light-surface-container-lowest dark:bg-dark-surface-container-high px-2.5 py-1 text-xs font-semibold"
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
              className="flex-1 rounded-xl border border-light-outline-variant/70 py-2.5 font-label text-sm font-semibold hover:bg-light-surface-container-low"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 rounded-xl bg-light-primary dark:bg-dark-primary py-2.5 font-label text-sm font-semibold text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container transition-colors"
            >
              {editingTodo ? 'Save Changes' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
