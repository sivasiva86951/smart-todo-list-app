export interface ChannelConfig {
  emailEnabled: boolean;
  emailAddress: string;
  whatsappEnabled: boolean;
  whatsappNumber: string;
  smsEnabled: boolean;
  smsNumber: string;
  webPushEnabled: boolean;
}

export interface SyncedCustomReminder {
  previousDayEnabled: boolean;
  previousDayTime: string;
  sameDayEnabled: boolean;
  sameDayTime: string;
  oneHourBefore?: boolean;
  halfHourBefore?: boolean;
  exactEnabled?: boolean;
  exactDate?: string;
  exactTime?: string;
}

export interface SyncedTodo {
  id: string;
  title: string;
  dueDate: string;
  dueTime?: string;
  category: string;
  priority: string;
  dailyRepeat?: boolean;
  reminderTiming: string;
  customReminder?: SyncedCustomReminder;
  completed: boolean;
}

export interface SyncedSettings {
  previousDayTime: string;
  sameDayMorningTime: string;
}

export interface UserSyncRecord {
  userId: string;
  timezoneOffsetMinutes: number;
  todos: SyncedTodo[];
  settings: SyncedSettings;
  channels: ChannelConfig;
  pushSubscription?: unknown;
  sentKeys: string[];
  updatedAt: string;
}

const memoryStore = new Map<string, UserSyncRecord>();
const INDEX_KEY = 'remindly:user_ids';

function hasRedis(): boolean {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
  );
}

async function redisCommand<T = unknown>(command: unknown[]): Promise<T | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
  });

  if (!res.ok) {
    throw new Error(`Upstash Redis error: ${res.status}`);
  }
  const data = (await res.json()) as { result: T };
  return data.result;
}

export async function saveUserRecord(record: UserSyncRecord): Promise<void> {
  if (!hasRedis()) {
    memoryStore.set(record.userId, record);
    return;
  }

  await redisCommand(['SET', `remindly:user:${record.userId}`, JSON.stringify(record)]);
  await redisCommand(['SADD', INDEX_KEY, record.userId]);
}

export async function getUserRecord(
  userId: string
): Promise<UserSyncRecord | null> {
  if (!hasRedis()) {
    return memoryStore.get(userId) || null;
  }

  const raw = await redisCommand<string | null>([
    'GET',
    `remindly:user:${userId}`,
  ]);
  if (!raw) return null;
  return JSON.parse(raw) as UserSyncRecord;
}

export async function getAllUserRecords(): Promise<UserSyncRecord[]> {
  if (!hasRedis()) {
    return Array.from(memoryStore.values());
  }

  const ids = (await redisCommand<string[]>(['SMEMBERS', INDEX_KEY])) || [];
  const records: UserSyncRecord[] = [];
  for (const id of ids) {
    const rec = await getUserRecord(id);
    if (rec) records.push(rec);
  }
  return records;
}
