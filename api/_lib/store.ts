import crypto from 'node:crypto';

export interface ChannelConfig {
  emailEnabled: boolean;
  emailAddress: string;
  webPushEnabled: boolean;
}

export interface SyncedCustomReminder {
  previousDayEnabled: boolean;
  previousDayTime: string;
  sameDayEnabled: boolean;
  sameDayTime: string;
  oneHourBefore?: boolean;
  halfHourBefore?: boolean;
  tenMinBefore?: boolean;
  fiveMinBefore?: boolean;
  customMinutesBefore?: number;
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
  completedAt?: string;
}

export interface SyncedSettings {
  previousDayTime: string;
  sameDayMorningTime: string;
}

export interface UserSyncRecord {
  userId: string;
  timezoneOffsetMinutes: number;
  todos: SyncedTodo[];
  categories?: string[];
  settings: SyncedSettings;
  channels: ChannelConfig;
  pushSubscription?: unknown;
  sentKeys: string[];
  updatedAt: string;
}

/**
 * Auto-delete non-daily tasks whose dueDate is more than 7 days in the past.
 */
export function pruneExpiredServerTodos(
  todos: SyncedTodo[],
  timezoneOffsetMinutes = -330
): { todos: SyncedTodo[]; removedCount: number } {
  const localNow = new Date(Date.now() - timezoneOffsetMinutes * 60 * 1000);
  const cutoff = new Date(localNow);
  cutoff.setUTCDate(cutoff.getUTCDate() - 7);
  const cutoffISO = cutoff.toISOString().slice(0, 10);

  const kept = todos.filter((t) => {
    if (t.dailyRepeat) return true;
    if (!t.dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(t.dueDate)) return true;
    return t.dueDate >= cutoffISO;
  });

  return { todos: kept, removedCount: todos.length - kept.length };
}

/* ==================== FIREBASE FIRESTORE REST ==================== */
interface FirebaseServiceAccount {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

let cachedFirebaseToken: { token: string; expiresAt: number } | null = null;

function getFirebaseConfig(): FirebaseServiceAccount | null {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as {
        project_id?: string;
        client_email?: string;
        private_key?: string;
      };
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return {
          projectId: parsed.project_id,
          clientEmail: parsed.client_email,
          privateKey: parsed.private_key.replace(/\\n/g, '\n'),
        };
      }
    } catch {
      // Ignore malformed JSON and check individual env vars
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (projectId && clientEmail && privateKey) {
    return { projectId, clientEmail, privateKey };
  }
  return null;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

async function getFirebaseAccessToken(
  cfg: FirebaseServiceAccount
): Promise<string> {
  if (cachedFirebaseToken && Date.now() < cachedFirebaseToken.expiresAt) {
    return cachedFirebaseToken.token;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: cfg.clientEmail,
      scope: 'https://www.googleapis.com/auth/datastore',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${payload}`);
  const signature = base64UrlEncode(signer.sign(cfg.privateKey));
  const jwt = `${header}.${payload}.${signature}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }).toString(),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text();
    throw new Error(`Firebase OAuth error: ${tokenRes.status} ${errText}`);
  }
  const tokenJson = (await tokenRes.json()) as {
    access_token: string;
    expires_in: number;
  };
  cachedFirebaseToken = {
    token: tokenJson.access_token,
    expiresAt: Date.now() + Math.max(60, tokenJson.expires_in - 300) * 1000,
  };
  return tokenJson.access_token;
}

function firestoreDocId(key: string): string {
  return base64UrlEncode(key);
}

async function firestoreGetDoc(
  cfg: FirebaseServiceAccount,
  collection: string,
  key: string
): Promise<string | null> {
  const token = await getFirebaseAccessToken(cfg);
  const docId = firestoreDocId(key);
  const url = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents/${collection}/${docId}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Firestore GET error: ${res.status}`);
  }
  const doc = (await res.json()) as {
    fields?: { dataJson?: { stringValue?: string } };
  };
  return doc.fields?.dataJson?.stringValue ?? null;
}

async function firestoreSetDoc(
  cfg: FirebaseServiceAccount,
  collection: string,
  key: string,
  dataJson: string
): Promise<void> {
  const token = await getFirebaseAccessToken(cfg);
  const docId = firestoreDocId(key);
  const url = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents/${collection}/${docId}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      fields: {
        key: { stringValue: key },
        dataJson: { stringValue: dataJson },
        updatedAt: { stringValue: new Date().toISOString() },
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`Firestore SET error: ${res.status}`);
  }
}

async function firestoreDelDoc(
  cfg: FirebaseServiceAccount,
  collection: string,
  key: string
): Promise<void> {
  const token = await getFirebaseAccessToken(cfg);
  const docId = firestoreDocId(key);
  const url = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents/${collection}/${docId}`;
  const res = await fetch(url, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`Firestore DELETE error: ${res.status}`);
  }
}

async function firestoreListCollection(
  cfg: FirebaseServiceAccount,
  collection: string
): Promise<string[]> {
  const token = await getFirebaseAccessToken(cfg);
  const url = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents/${collection}?pageSize=200`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`Firestore LIST error: ${res.status}`);
  }
  const data = (await res.json()) as {
    documents?: { fields?: { dataJson?: { stringValue?: string } } }[];
  };
  return (data.documents || [])
    .map((d) => d.fields?.dataJson?.stringValue)
    .filter((v): v is string => Boolean(v));
}

/* ==================== UPSTASH REDIS FALLBACK ==================== */
const memoryStore = new Map<string, UserSyncRecord>();
const INDEX_KEY = 'remindly:user_ids';

function getRedisConfig(): { url?: string; token?: string } {
  return {
    url: process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL,
    token:
      process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN,
  };
}

function hasRedis(): boolean {
  const { url, token } = getRedisConfig();
  return Boolean(url && token);
}

export function getStorageBackend(): 'firebase' | 'redis' | 'memory' {
  if (getFirebaseConfig()) return 'firebase';
  if (hasRedis()) return 'redis';
  return 'memory';
}

async function redisCommand<T = unknown>(command: unknown[]): Promise<T | null> {
  const { url, token } = getRedisConfig();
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

/* ==================== UNIFIED STORAGE API ==================== */
export async function saveUserRecord(record: UserSyncRecord): Promise<void> {
  const { todos } = pruneExpiredServerTodos(
    record.todos,
    record.timezoneOffsetMinutes
  );
  const cleanRecord: UserSyncRecord = { ...record, todos };

  const fb = getFirebaseConfig();
  if (fb) {
    await firestoreSetDoc(
      fb,
      'smarttodo_users',
      cleanRecord.userId,
      JSON.stringify(cleanRecord)
    );
    return;
  }

  if (!hasRedis()) {
    memoryStore.set(cleanRecord.userId, cleanRecord);
    return;
  }

  await redisCommand([
    'SET',
    `remindly:user:${cleanRecord.userId}`,
    JSON.stringify(cleanRecord),
  ]);
  await redisCommand(['SADD', INDEX_KEY, cleanRecord.userId]);
}

export async function getUserRecord(
  userId: string
): Promise<UserSyncRecord | null> {
  let rec: UserSyncRecord | null = null;

  const fb = getFirebaseConfig();
  if (fb) {
    const raw = await firestoreGetDoc(fb, 'smarttodo_users', userId);
    rec = raw ? (JSON.parse(raw) as UserSyncRecord) : null;
  } else if (!hasRedis()) {
    rec = memoryStore.get(userId) || null;
  } else {
    const raw = await redisCommand<string | null>([
      'GET',
      `remindly:user:${userId}`,
    ]);
    rec = raw ? (JSON.parse(raw) as UserSyncRecord) : null;
  }

  if (!rec) return null;
  const { todos, removedCount } = pruneExpiredServerTodos(
    rec.todos || [],
    rec.timezoneOffsetMinutes
  );
  if (removedCount > 0) {
    rec = { ...rec, todos, updatedAt: new Date().toISOString() };
    await saveUserRecord(rec);
  }
  return rec;
}

export async function getAllUserRecords(): Promise<UserSyncRecord[]> {
  const fb = getFirebaseConfig();
  if (fb) {
    const rawDocs = await firestoreListCollection(fb, 'smarttodo_users');
    const records: UserSyncRecord[] = [];
    for (const raw of rawDocs) {
      const rec = JSON.parse(raw) as UserSyncRecord;
      const { todos, removedCount } = pruneExpiredServerTodos(
        rec.todos || [],
        rec.timezoneOffsetMinutes
      );
      if (removedCount > 0) {
        const cleaned = { ...rec, todos, updatedAt: new Date().toISOString() };
        await saveUserRecord(cleaned);
        records.push(cleaned);
      } else {
        records.push(rec);
      }
    }
    return records;
  }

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

const kvMemory = new Map<string, string>();

export async function kvGet(key: string): Promise<string | null> {
  const fb = getFirebaseConfig();
  if (fb) return firestoreGetDoc(fb, 'smarttodo_kv', key);
  if (!hasRedis()) return kvMemory.get(key) || null;
  return (await redisCommand<string | null>(['GET', key])) || null;
}

export async function kvSet(key: string, value: string): Promise<void> {
  const fb = getFirebaseConfig();
  if (fb) {
    await firestoreSetDoc(fb, 'smarttodo_kv', key, value);
    return;
  }
  if (!hasRedis()) {
    kvMemory.set(key, value);
    return;
  }
  await redisCommand(['SET', key, value]);
}

export async function kvDel(key: string): Promise<void> {
  const fb = getFirebaseConfig();
  if (fb) {
    await firestoreDelDoc(fb, 'smarttodo_kv', key);
    return;
  }
  if (!hasRedis()) {
    kvMemory.delete(key);
    return;
  }
  await redisCommand(['DEL', key]);
}
