import { ChannelConfig } from './store';

export interface NotificationPayload {
  title: string;
  body: string;
  tag?: string;
  task?: {
    title: string;
    dueDate?: string;
    dueTime?: string;
    category?: string;
    priority?: string;
    notes?: string;
    dailyRepeat?: boolean;
  };
}

export interface ChannelDispatchResult {
  channel: 'email' | 'webPush';
  status: 'sent' | 'skipped' | 'error';
  detail?: string;
}

async function sendEmail(
  to: string,
  payload: NotificationPayload
): Promise<ChannelDispatchResult> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL || 'Remindly <onboarding@resend.dev>';

  if (!apiKey) {
    return {
      channel: 'email',
      status: 'skipped',
      detail: 'RESEND_API_KEY not configured on server',
    };
  }

  const recipients = to
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean);

  const t = payload.task;
  const detailsHtml = t
    ? `
      <table style="width:100%;border-collapse:collapse;margin:12px 0 16px;font-size:14px;color:#1b1c19;">
        <tr><td style="padding:6px 0;color:#594143;width:100px;"><strong>Task</strong></td><td style="padding:6px 0;">${t.title}</td></tr>
        ${t.dueDate ? `<tr><td style="padding:6px 0;color:#594143;"><strong>Due</strong></td><td style="padding:6px 0;">${t.dueDate}${t.dueTime ? ` at ${t.dueTime}` : ''}${t.dailyRepeat ? ' (Daily)' : ''}</td></tr>` : ''}
        ${t.category ? `<tr><td style="padding:6px 0;color:#594143;"><strong>Category</strong></td><td style="padding:6px 0;">${t.category}</td></tr>` : ''}
        ${t.priority ? `<tr><td style="padding:6px 0;color:#594143;"><strong>Priority</strong></td><td style="padding:6px 0;text-transform:capitalize;">${t.priority}</td></tr>` : ''}
        ${t.notes ? `<tr><td style="padding:6px 0;color:#594143;"><strong>Notes</strong></td><td style="padding:6px 0;">${t.notes}</td></tr>` : ''}
      </table>
    `
    : `<p style="color:#334155;font-size:15px;line-height:1.5;margin:0 0 16px;">${payload.body}</p>`;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: recipients,
      subject: t ? `Task Reminder: ${t.title}` : payload.title,
      html: `
        <div style="font-family:Poppins,sans-serif;max-width:480px;margin:auto;padding:20px;border:1px solid #cbd5e1;border-radius:14px;background:#f8fafc;">
          <h2 style="color:#4f46e5;margin:0 0 8px;">${payload.title}</h2>
          ${detailsHtml}
          <p style="color:#64748b;font-size:12px;margin:0;">SmartTodo</p>
        </div>
      `,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    return { channel: 'email', status: 'error', detail: errText };
  }

  return { channel: 'email', status: 'sent' };
}

async function sendWebPush(
  subscription: unknown,
  payload: NotificationPayload
): Promise<ChannelDispatchResult> {
  const pub = process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || 'mailto:admin@example.com';

  if (!pub || !priv) {
    return {
      channel: 'webPush',
      status: 'skipped',
      detail: 'VAPID keys not configured on server',
    };
  }
  if (!subscription) {
    return {
      channel: 'webPush',
      status: 'skipped',
      detail: 'No device push subscription saved',
    };
  }

  try {
    const webpushModule = (await import('web-push')) as unknown as {
      default?: typeof import('web-push');
      setVapidDetails?: typeof import('web-push').setVapidDetails;
      sendNotification?: typeof import('web-push').sendNotification;
    };
    const webpush = webpushModule.default?.setVapidDetails
      ? webpushModule.default
      : (webpushModule as typeof import('web-push'));
    webpush.setVapidDetails(subject, pub, priv);
    await webpush.sendNotification(
      subscription as Parameters<typeof webpush.sendNotification>[0],
      JSON.stringify(payload)
    );
    return { channel: 'webPush', status: 'sent' };
  } catch (err) {
    return {
      channel: 'webPush',
      status: 'error',
      detail: err instanceof Error ? err.message : 'Web push failed',
    };
  }
}

export async function dispatchAllChannels(
  channels: ChannelConfig,
  pushSubscription: unknown,
  payload: NotificationPayload
): Promise<ChannelDispatchResult[]> {
  const tasks: Promise<ChannelDispatchResult>[] = [];

  if (channels.emailEnabled && channels.emailAddress) {
    tasks.push(sendEmail(channels.emailAddress, payload));
  }
  if (channels.webPushEnabled && pushSubscription) {
    tasks.push(sendWebPush(pushSubscription, payload));
  }

  return Promise.all(tasks);
}
