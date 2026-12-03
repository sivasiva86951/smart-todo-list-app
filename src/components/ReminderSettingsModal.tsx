import React, { useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  Clock,
  Mail,
  MessageCircle,
  Send,
  Smartphone,
  Volume2,
  X,
} from 'lucide-react';
import { NotificationChannels, ReminderSettings } from '../types/todo';
import { formatTime12h } from '../utils/dateUtils';
import {
  sendBackendTestNotification,
  subscribeToWebPush,
  TestChannelResult,
} from '../utils/pushClient';

interface ReminderSettingsModalProps {
  isOpen: boolean;
  settings: ReminderSettings;
  channels: NotificationChannels;
  pushSubscription: PushSubscription | null;
  permissionState: NotificationPermission;
  onClose: () => void;
  onUpdateSettings: (next: ReminderSettings) => void;
  onUpdateChannels: (next: NotificationChannels) => void;
  onUpdatePushSubscription: (sub: PushSubscription | null) => void;
  onRequestPermission: () => Promise<NotificationPermission>;
  onSendTest: () => void;
}

const MORNING_PRESETS = ['07:30', '08:00', '08:30', '08:45', '09:00'];
const EVENING_PRESETS = ['17:00', '18:00', '19:00', '20:00', '21:00'];

export const ReminderSettingsModal: React.FC<ReminderSettingsModalProps> = ({
  isOpen,
  settings,
  channels,
  pushSubscription,
  permissionState,
  onClose,
  onUpdateSettings,
  onUpdateChannels,
  onUpdatePushSubscription,
  onRequestPermission,
  onSendTest,
}) => {
  const [pushStatusMsg, setPushStatusMsg] = useState<string | null>(null);
  const [testingChannels, setTestingChannels] = useState(false);
  const [channelResults, setChannelResults] = useState<TestChannelResult[] | null>(
    null
  );

  if (!isOpen) return null;

  const handleMorningTimeChange = (val: string) => {
    onUpdateSettings({ ...settings, sameDayMorningTime: val });
  };

  const handleSubscribeWebPush = async () => {
    setPushStatusMsg(null);
    const { subscription, error } = await subscribeToWebPush();
    if (subscription) {
      onUpdatePushSubscription(subscription);
      onUpdateChannels({ ...channels, webPushEnabled: true });
      setPushStatusMsg('Device subscribed for background Web Push!');
    } else {
      setPushStatusMsg(error || 'Could not enable Web Push.');
    }
  };

  const handleTestBackendChannels = async () => {
    setTestingChannels(true);
    setChannelResults(null);
    const res = await sendBackendTestNotification({
      channels,
      pushSubscription,
    });
    setTestingChannels(false);
    if (res.results.length > 0) {
      setChannelResults(res.results);
    } else if (res.error) {
      setChannelResults([
        { channel: 'email', status: 'error', detail: res.error },
      ]);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-xs sm:items-center sm:p-4">
      <div
        className="animate-slide-up sm:animate-fade-scale max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-slate-900 sm:max-w-lg sm:rounded-3xl sm:p-6"
        role="dialog"
        aria-modal="true"
      >
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-200 dark:bg-slate-700 sm:hidden" />

        <div className="flex items-center justify-between pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
              <BellRing className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Reminder & Channel Settings
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Customize times & delivery channels
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5">
          {/* Browser Push Notifications */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  In-Browser & Device Alerts
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Instant alerts when open + background Web Push when subscribed.
                </p>
              </div>
              {permissionState === 'granted' ? (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      browserNotificationsEnabled:
                        !settings.browserNotificationsEnabled,
                    })
                  }
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    settings.browserNotificationsEnabled
                      ? 'bg-indigo-600'
                      : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                >
                  <span
                    className={`block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow-xs transition-transform ${
                      settings.browserNotificationsEnabled
                        ? 'translate-x-5.5'
                        : 'translate-x-0.5'
                    }`}
                  />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onRequestPermission}
                  className="shrink-0 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
                >
                  Enable
                </button>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3 dark:border-slate-700/70">
              <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                <CheckCircle2
                  className={`h-3.5 w-3.5 ${
                    permissionState === 'granted'
                      ? 'text-emerald-500'
                      : 'text-slate-400'
                  }`}
                />
                Browser:{' '}
                <span className="capitalize font-semibold">
                  {permissionState}
                </span>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSubscribeWebPush}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-500/20 dark:text-indigo-300"
                >
                  {pushSubscription ? 'Web Push Active' : 'Enable Web Push'}
                </button>
                <button
                  type="button"
                  onClick={onSendTest}
                  className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-indigo-600 shadow-xs ring-1 ring-slate-200 transition-colors hover:bg-indigo-50 dark:bg-slate-700 dark:text-indigo-300 dark:ring-slate-600"
                >
                  <Bell className="h-3 w-3" />
                  Test Local
                </button>
              </div>
            </div>
            {pushStatusMsg && (
              <p className="mt-2 text-xs font-medium text-indigo-600 dark:text-indigo-300">
                {pushStatusMsg}
              </p>
            )}
          </div>

          {/* Backend Delivery Channels: Email, WhatsApp, SMS */}
          <div className="space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Background Channels (Even When Closed)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sent by the Vercel backend every 15 minutes
                </p>
              </div>
              <button
                type="button"
                disabled={testingChannels}
                onClick={handleTestBackendChannels}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Send className="h-3 w-3" />
                {testingChannels ? 'Sending...' : 'Test Channels'}
              </button>
            </div>

            {/* Email */}
            <div className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  <Mail className="h-4 w-4 text-indigo-500" />
                  Email Reminders
                </label>
                <input
                  type="checkbox"
                  checked={channels.emailEnabled}
                  onChange={(e) =>
                    onUpdateChannels({
                      ...channels,
                      emailEnabled: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
              </div>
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
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              )}
            </div>

            {/* WhatsApp */}
            <div className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  <MessageCircle className="h-4 w-4 text-emerald-500" />
                  WhatsApp Reminders
                </label>
                <input
                  type="checkbox"
                  checked={channels.whatsappEnabled}
                  onChange={(e) =>
                    onUpdateChannels({
                      ...channels,
                      whatsappEnabled: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
              </div>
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
                  placeholder="+919876543210 (include country code)"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              )}
            </div>

            {/* SMS */}
            <div className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  <Smartphone className="h-4 w-4 text-sky-500" />
                  SMS Reminders
                </label>
                <input
                  type="checkbox"
                  checked={channels.smsEnabled}
                  onChange={(e) =>
                    onUpdateChannels({
                      ...channels,
                      smsEnabled: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
              </div>
              {channels.smsEnabled && (
                <input
                  type="tel"
                  value={channels.smsNumber}
                  onChange={(e) =>
                    onUpdateChannels({
                      ...channels,
                      smsNumber: e.target.value,
                    })
                  }
                  placeholder="+919876543210 (include country code)"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              )}
            </div>

            {channelResults && (
              <div className="space-y-1 rounded-xl border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-700 dark:bg-slate-900">
                {channelResults.map((r) => (
                  <div
                    key={r.channel}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="font-semibold capitalize">
                      {r.channel}
                    </span>
                    <span
                      className={
                        r.status === 'sent'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : r.status === 'skipped'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-rose-600 dark:text-rose-400'
                      }
                    >
                      {r.status}
                      {r.detail ? ` (${r.detail})` : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Sound Toggle */}
          <div className="flex items-center justify-between rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <Volume2 className="h-5 w-5 text-indigo-500" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Reminder Chime Sound
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Play a gentle tone when an in-app reminder triggers
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  soundEnabled: !settings.soundEnabled,
                })
              }
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                settings.soundEnabled
                  ? 'bg-indigo-600'
                  : 'bg-slate-300 dark:bg-slate-600'
              }`}
            >
              <span
                className={`block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow-xs transition-transform ${
                  settings.soundEnabled ? 'translate-x-5.5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          {/* Previous Day Time */}
          <div>
            <label className="mb-1.5 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <span>Default Previous Day Time</span>
              <span className="text-indigo-600 dark:text-indigo-400">
                {formatTime12h(settings.previousDayTime)}
              </span>
            </label>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {EVENING_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ ...settings, previousDayTime: preset })
                  }
                  className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    settings.previousDayTime === preset
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {formatTime12h(preset)}
                </button>
              ))}
            </div>
            <div className="relative">
              <Clock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="time"
                value={settings.previousDayTime}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    previousDayTime: e.target.value,
                  })
                }
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm font-semibold text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          {/* Same Day Time */}
          <div>
            <label className="mb-1.5 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <span>Default Same Day Time</span>
              <span className="text-indigo-600 dark:text-indigo-400">
                {formatTime12h(settings.sameDayMorningTime)}
              </span>
            </label>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {MORNING_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleMorningTimeChange(preset)}
                  className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    settings.sameDayMorningTime === preset
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {formatTime12h(preset)}
                </button>
              ))}
            </div>
            <div className="relative">
              <Clock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="time"
                value={settings.sameDayMorningTime}
                onChange={(e) => handleMorningTimeChange(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm font-semibold text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              You can also set a custom time per task when creating or editing it.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full rounded-2xl bg-slate-900 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700"
        >
          Done
        </button>
      </div>
    </div>
  );
};
