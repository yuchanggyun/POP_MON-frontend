// GET /api/bom-hub-mrp/users?q= — 재직자 검색 (생성자 필터 + 쓰기 담당자 공용). READ-ONLY.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { searchUsers } from '../../../lib/mrp.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  const q = String(Array.isArray(req.query.q) ? req.query.q[0] : req.query.q ?? '').trim();
  if (q.length < 1 || q.length > 30) {
    return res.status(400).json({ ok: false, error: '검색어 1~30자', code: 'BAD_PARAM' });
  }
  try {
    const pool = await getPool();
    const rows = await searchUsers(pool, q);
    return res.status(200).json({ ok: true, data: { rows } });
  } catch (e: any) {
    console.error('[bom-hub-mrp/users]', e);
    return res.status(500).json({ ok: false, error: 'DB 조회 실패', code: 'DB_ERROR' });
  }
}
