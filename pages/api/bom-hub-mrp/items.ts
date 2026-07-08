// GET /api/bom-hub-mrp/items — 자재집계(SS3). READ-ONLY. 내부 _SLGGetInOutStock 포함(중량 쿼리).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryItems } from '../../../lib/mrp.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  const orderSeq = Number(Array.isArray(req.query.orderSeq) ? req.query.orderSeq[0] : req.query.orderSeq);
  if (!Number.isInteger(orderSeq) || orderSeq <= 0) {
    return res.status(400).json({ ok: false, error: 'orderSeq 필수', code: 'BAD_PARAM' });
  }
  try {
    const t0 = Date.now();
    const pool = await getPool();
    const rows = await queryItems(pool, orderSeq);
    return res.status(200).json({ ok: true, data: { rows }, meta: { elapsedMs: Date.now() - t0, rowCount: rows.length } });
  } catch (e: any) {
    console.error('[bom-hub-mrp/items]', e);
    return res.status(500).json({ ok: false, error: 'DB 조회 실패', code: 'DB_ERROR' });
  }
}
