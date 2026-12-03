export type Priority = 'low' | 'medium' | 'high';

export type Category = 'Work' | 'Personal' | 'Health' | 'Errands' | 'Other';

export type ReminderTiming =
  | 'none'
  | 'previous_day'
  | 'same_day_before_9am'
  | 'both'
  | 'custom';

export type FilterView = 'all' | 'today' | 'upcoming' | 'reminders' | 'completed';

export interface CustomReminderConfig {
  previousDayEnabled: boolean;
  previousDayTime: string; // HH:mm
  sameDayEnabled: boolean;
  sameDayTime: string; // HH:mm
  oneHourBefore?: boolean;
  halfHourBefore?: boolean;
  exactEnabled?: boolean;
  exactDate?: string; // YYYY-MM-DD
  exactTime?: string; // HH:mm
}

export interface Todo {
  id: string;
  title: string;
  notes?: string;
  dueDate: string; // YYYY-MM-DD
  dueTime?: string; // HH:mm
  priority: Priority;
  category: Category;
  dailyRepeat?: boolean;
  reminderTiming: ReminderTiming;
  customReminder?: CustomReminderConfig;
  completed: boolean;
  createdAt: string;
  completedAt?: string;
}

export interface NotificationChannels {
  emailEnabled: boolean;
  emailAddress: string;
  whatsappEnabled: boolean;
  whatsappNumber: string;
  smsEnabled: boolean;
  smsNumber: string;
  webPushEnabled: boolean;
  autoHighlightGoogleCalendar?: boolean;
}

export interface ReminderSettings {
  browserNotificationsEnabled: boolean;
  soundEnabled: boolean;
  previousDayTime: string; // HH:mm, default "18:00"
  sameDayMorningTime: string; // HH:mm, default "08:30"
}

export interface TriggeredReminder {
  key: string;
  todoId: string;
  kind: 'previous_day' | 'same_day_before_9am' | 'custom_exact';
  title: string;
  dueDate: string;
  dueTime?: string;
  scheduledAt: string;
  priority: Priority;
  category: Category;
  dismissed: boolean;
}
