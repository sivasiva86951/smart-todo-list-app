import { ChannelConfig } from './store';

export interface NotificationPayload {
  title: string;
  body: string;
  tag?: string;
}

export interface ChannelDispatchResult {
  channel: 'email' | 'whatsapp' | 'sms' | 'webPush';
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

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: recipients,
      subject: payload.title,
      html: `
        <div style="font-family:sans-serif;max-width:480px;margin:auto;padding:20px;border:1px solid #e2e8f0;border-radius:16px;">
          <h2 style="color:#4f46e5;margin:0 0 8px;">${payload.title}</h2>
          <p style="color:#334155;font-size:15px;line-height:1.5;margin:0 0 16px;">${payload.body}</p>
          <p style="color:#94a3b8;font-size:12px;margin:0;">Sent by Remindly To-Do App</p>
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

async function sendTwilioMessage(
  channel: 'sms' | 'whatsapp',
  to: string,
  payload: NotificationPayload
): Promise<ChannelDispatchResult> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from =
    channel === 'whatsapp'
      ? process.env.TWILIO_WHATSAPP_FROM
      : process.env.TWILIO_SMS_FROM;

  if (!sid || !token || !from) {
    return {
      channel,
      status: 'skipped',
      detail: `Twilio ${channel.toUpperCase()} env vars not configured`,
    };
  }

  const formattedTo =
    channel === 'whatsapp' && !to.startsWith('whatsapp:')
      ? `whatsapp:${to}`
      : to;
  const formattedFrom =
    channel === 'whatsapp' && !from.startsWith('whatsapp:')
      ? `whatsapp:${from}`
      : from;

  const params = new URLSearchParams({
    To: formattedTo,
    From: formattedFrom,
    Body: `${payload.title}\n${payload.body}`,
  });

  const auth = Buffer.from(`${sid}:${token}`).toString('base64');
  const res = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    return { channel, status: 'error', detail: errText };
  }

  return { channel, status: 'sent' };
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
    const webpushModule = await import('web-push');
    const webpush = webpushModule.default;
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
  if (channels.whatsappEnabled && channels.whatsappNumber) {
    tasks.push(sendTwilioMessage('whatsapp', channels.whatsappNumber, payload));
  }
  if (channels.smsEnabled && channels.smsNumber) {
    tasks.push(sendTwilioMessage('sms', channels.smsNumber, payload));
  }
  if (channels.webPushEnabled && pushSubscription) {
    tasks.push(sendWebPush(pushSubscription, payload));
  }

  return Promise.all(tasks);
}
