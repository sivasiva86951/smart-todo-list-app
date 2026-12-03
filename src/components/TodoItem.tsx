import React from 'react';
import {
  Bell,
  BellOff,
  Calendar,
  CalendarPlus,
  Check,
  Clock,
  Pencil,
  Trash2,
} from 'lucide-react';
import { ReminderSettings, Todo } from '../types/todo';
import {
  downloadTodoAsICS,
  formatDueDateLabel,
  formatTime12h,
  getReminderBadgeText,
  isOverdue,
} from '../utils/dateUtils';

interface TodoItemProps {
  todo: Todo;
  settings: ReminderSettings;
  onToggle: (id: string) => void;
  onEdit: (todo: Todo) => void;
  onDelete: (id: string) => void;
}

const PRIORITY_STYLES = {
  high: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  medium:
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  low: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
};

const CATEGORY_STYLES: Record<string, string> = {
  Work: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300',
  Personal: 'bg-purple-50 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300',
  Health: 'bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300',
  Errands: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  Other: 'bg-slate-100 text-slate-700 dark:bg-slate-700/60 dark:text-slate-300',
};

export const TodoItem: React.FC<TodoItemProps> = ({
  todo,
  settings,
  onToggle,
  onEdit,
  onDelete,
}) => {
  const overdue = isOverdue(todo);

  return (
    <div
      className={`group relative flex items-start gap-3.5 rounded-2xl border p-4 transition-all duration-200 ${
        todo.completed
          ? 'border-slate-200/70 bg-slate-50/60 opacity-75 dark:border-slate-800/70 dark:bg-slate-900/40'
          : overdue
            ? 'border-rose-200 bg-white shadow-sm hover:shadow-md dark:border-rose-500/30 dark:bg-slate-900'
            : 'border-slate-200/80 bg-white shadow-sm hover:border-indigo-200 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-500/40'
      }`}
    >
      {/* Checkbox */}
      <button
        type="button"
        onClick={() => onToggle(todo.id)}
        aria-label={todo.completed ? 'Mark as incomplete' : 'Mark as complete'}
        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-all active:scale-90 ${
          todo.completed
            ? 'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500'
            : todo.priority === 'high'
              ? 'border-rose-400 hover:border-rose-500 dark:border-rose-500/70'
              : 'border-slate-300 hover:border-indigo-500 dark:border-slate-600 dark:hover:border-indigo-400'
        }`}
      >
        {todo.completed && <Check className="h-3.5 w-3.5 stroke-[3]" />}
      </button>

      {/* Content */}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h3
            onClick={() => onEdit(todo)}
            className={`cursor-pointer text-[15px] font-semibold leading-snug transition-colors ${
              todo.completed
                ? 'text-slate-400 line-through dark:text-slate-500'
                : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {todo.title}
          </h3>

          {/* Priority Badge */}
          <span
            className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold capitalize ${
              PRIORITY_STYLES[todo.priority]
            }`}
          >
            {todo.priority}
          </span>
        </div>

        {todo.notes && (
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {todo.notes}
          </p>
        )}

        {/* Meta Chips */}
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {/* Category */}
          <span
            className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[11px] font-medium ${
              CATEGORY_STYLES[todo.category] || CATEGORY_STYLES.Other
            }`}
          >
            {todo.category}
          </span>

          {/* Due Date & Time */}
          {todo.dueDate && (
            <span
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-medium ${
                overdue
                  ? 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              <Calendar className="h-3 w-3" />
              {formatDueDateLabel(todo.dueDate)}
              {todo.dueTime && (
                <>
                  <span className="opacity-50">·</span>
                  <Clock className="h-3 w-3" />
                  {formatTime12h(todo.dueTime)}
                </>
              )}
            </span>
          )}

          {/* Reminder Status */}
          {!todo.completed && (
            <span
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-medium ${
                todo.reminderTiming === 'none'
                  ? 'bg-slate-100 text-slate-400 dark:bg-slate-800/70 dark:text-slate-500'
                  : 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300'
              }`}
            >
              {todo.reminderTiming === 'none' ? (
                <BellOff className="h-3 w-3" />
              ) : (
                <Bell className="h-3 w-3" />
              )}
              {getReminderBadgeText(todo, settings)}
            </span>
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex shrink-0 items-center gap-1 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100">
        {!todo.completed && todo.reminderTiming !== 'none' && (
          <button
            type="button"
            onClick={() => downloadTodoAsICS(todo, settings)}
            title="Export reminder to Calendar (.ics)"
            className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-500/15 dark:hover:text-indigo-300"
          >
            <CalendarPlus className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => onEdit(todo)}
          title="Edit task"
          className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <Pencil className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onDelete(todo.id)}
          title="Delete task"
          className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
