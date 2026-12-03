import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getUserRecord } from './_lib/store';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const userId = String(req.query.userId || 'default_user');
  try {
    const record = await getUserRecord(userId);
    const hasDatabase = Boolean(
      (process.env.UPSTASH_REDIS_REST_URL &&
        process.env.UPSTASH_REDIS_REST_TOKEN) ||
        (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN)
    );
    return res.status(200).json({
      ok: true,
      hasDatabase,
      userId,
      todos: record?.todos || [],
      categories: record?.categories || null,
      updatedAt: record?.updatedAt || null,
    });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to fetch tasks',
    });
  }
}
