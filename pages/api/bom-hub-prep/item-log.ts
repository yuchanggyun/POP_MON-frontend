// GET /api/bom-hub-prep/item-log?orderInfoSeq=&specSerl= — 관리그룹 1행 입력 이력(시간역순). READ-ONLY.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryPrepItemLog } from '../../../lib/specPrep.mjs';

type Ok = { ok: true; data: { rows: any[] } };
type Err = { ok: false; error: string; code: string };

function toPosInt(v: unknown): number | null {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  const orderInfoSeq = toPosInt(req.query.orderInfoSeq);
  const specSerl = toPosInt(req.query.specSerl);
  if (!orderInfoSeq || !specSerl) return res.status(400).json({ ok: false, error: 'orderInfoSeq/specSerl 필수', code: 'BAD_PARAM' });
  try {
    const pool = await getPool();
    const rows = await queryPrepItemLog(pool, { companySeq: 1, orderInfoSeq, specSerl });
    return res.status(200).json({ ok: true, data: { rows } });
  } catch (e: any) {
    console.error('[bom-hub-prep/item-log]', e);
    return res.status(500).json({ ok: false, error: 'DB 조회 실패', code: 'DB_ERROR' });
  }
}
