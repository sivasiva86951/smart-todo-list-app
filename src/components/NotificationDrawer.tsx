import React from 'react';
import { Bell, Check, CheckCheck, Sparkles, X } from 'lucide-react';
import { TriggeredReminder } from '../types/todo';
import { formatDueDateLabel, formatTime12h } from '../utils/dateUtils';

interface NotificationDrawerProps {
  isOpen: boolean;
  reminders: TriggeredReminder[];
  onClose: () => void;
  onDismiss: (key: string) => void;
  onDismissAll: () => void;
  onCompleteTask: (todoId: string, reminderKey: string) => void;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  isOpen,
  reminders,
  onClose,
  onDismiss,
  onDismissAll,
  onCompleteTask,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-xs sm:items-center sm:p-4">
      <div
        className="animate-slide-up sm:animate-fade-scale flex max-h-[85vh] w-full flex-col rounded-t-3xl bg-white shadow-2xl dark:bg-slate-900 sm:max-w-md sm:rounded-3xl"
        role="dialog"
        aria-modal="true"
      >
        <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-slate-200 dark:bg-slate-700 sm:hidden" />

        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Active Reminders
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {reminders.length} unread alert{reminders.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {reminders.length > 0 && (
              <button
                type="button"
                onClick={onDismissAll}
                className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-500/15"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Clear all
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {reminders.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800">
                <Sparkles className="h-6 w-6" />
              </div>
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                You&apos;re all caught up!
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-400">
                Previous-day and before-9 AM reminders will appear here when they
                trigger.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {reminders.map((rem) => (
                <div
                  key={rem.key}
                  className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`inline-flex rounded-lg px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                        rem.kind === 'previous_day'
                          ? 'bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300'
                          : 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                      }`}
                    >
                      {rem.kind === 'previous_day'
                        ? 'Previous Day Alert'
                        : rem.kind === 'custom_exact'
                          ? 'Custom Reminder'
                          : 'Same Day Alert'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDismiss(rem.key)}
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      title="Dismiss"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <h4 className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                    {rem.title}
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Due {formatDueDateLabel(rem.dueDate)}
                    {rem.dueTime ? ` at ${formatTime12h(rem.dueTime)}` : ''} ·{' '}
                    {rem.category}
                  </p>

                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => onCompleteTask(rem.todoId, rem.key)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Mark Done
                    </button>
                    <button
                      type="button"
                      onClick={() => onDismiss(rem.key)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
