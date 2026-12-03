import React from 'react';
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
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4">
      <div
        className="animate-slide-up flex max-h-[85vh] w-full flex-col rounded-t-3xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/70 dark:border-dark-outline-variant/70 shadow-2xl sm:max-w-md sm:rounded-2xl"
        role="dialog"
        aria-modal="true"
      >
        <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-light-outline-variant/60 sm:hidden" />

        <div className="flex items-center justify-between border-b border-light-outline-variant/50 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-light-secondary/15 text-light-secondary dark:text-dark-secondary">
              <span className="material-symbols-outlined text-[20px]">
                notifications_active
              </span>
            </div>
            <div>
              <h2 className="font-headline text-base font-bold">
                Active Reminders
              </h2>
              <p className="font-body text-xs text-light-on-surface-variant">
                {reminders.length} unread alert{reminders.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {reminders.length > 0 && (
              <button
                type="button"
                onClick={onDismissAll}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-label text-xs font-semibold text-light-primary dark:text-dark-primary hover:bg-light-primary/10"
              >
                <span className="material-symbols-outlined text-[15px]">
                  done_all
                </span>
                Clear all
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {reminders.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <span className="material-symbols-outlined text-[36px] text-light-tertiary dark:text-dark-tertiary mb-2">
                verified
              </span>
              <p className="font-title text-sm font-semibold">
                You&apos;re all caught up!
              </p>
              <p className="mt-1 max-w-xs font-body text-xs text-light-on-surface-variant">
                Previous-day, same-day, and custom reminders will appear here
                when triggered.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {reminders.map((rem) => (
                <div
                  key={rem.key}
                  className="rounded-xl border border-light-outline-variant/60 bg-light-surface-container-low dark:bg-dark-surface-container p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex rounded-full bg-light-secondary/15 px-2.5 py-0.5 font-label text-[10px] font-bold uppercase tracking-wider text-light-secondary dark:text-dark-secondary">
                      {rem.kind === 'previous_day'
                        ? 'Previous Day Alert'
                        : rem.kind === 'custom_exact'
                          ? 'Custom Reminder'
                          : 'Same Day Alert'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDismiss(rem.key)}
                      aria-label="Dismiss"
                      className="text-light-on-surface-variant hover:text-light-on-surface"
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        close
                      </span>
                    </button>
                  </div>

                  <h4 className="mt-2 font-title text-sm font-semibold">
                    {rem.title}
                  </h4>
                  <p className="mt-0.5 font-body text-xs text-light-on-surface-variant">
                    Due {formatDueDateLabel(rem.dueDate)}
                    {rem.dueTime ? ` at ${formatTime12h(rem.dueTime)}` : ''} •{' '}
                    {rem.category}
                  </p>

                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => onCompleteTask(rem.todoId, rem.key)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-light-primary dark:bg-dark-primary py-1.5 font-label text-xs font-semibold text-light-on-primary dark:text-dark-on-primary"
                    >
                      <span className="material-symbols-outlined text-[14px]">
                        check
                      </span>
                      Mark Done
                    </button>
                    <button
                      type="button"
                      onClick={() => onDismiss(rem.key)}
                      className="rounded-lg border border-light-outline-variant/70 bg-light-surface-container-lowest dark:bg-dark-surface-container-high px-3 py-1.5 font-label text-xs font-semibold"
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
