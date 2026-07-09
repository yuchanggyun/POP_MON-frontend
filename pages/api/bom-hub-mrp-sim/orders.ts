// GET /api/bom-hub-mrp-sim/orders — 사양구조 호기 목록 (queryOrderInfo 재사용). READ-ONLY.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryOrderInfo } from '../../../lib/bomHub.mjs';

function toInt(v: unknown): number { const n = Number(Array.isArray(v) ? v[0] : v); return Number.isInteger(n) && n > 0 ? n : 0; }

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  const bizUnit = toInt(req.query.bizUnit); const specSeq = toInt(req.query.specSeq);
  if (!bizUnit || !specSeq) return res.status(400).json({ ok: false, error: 'bizUnit/specSeq 필수', code: 'BAD_PARAM' });
  const inOutCheckYN = String(req.query.inOutCheckYN ?? '1') === '1';
  try {
    const pool = await getPool();
    const rows = await queryOrderInfo(pool, { bizUnit, specSeq, inOutCheckYN });
    return res.status(200).json({ ok: true, data: { rows } });
  } catch (e: any) {
    console.error('[bom-hub-mrp-sim/orders]', e);
    return res.status(500).json({ ok: false, error: 'DB 조회 실패', code: 'DB_ERROR' });
  }
}
