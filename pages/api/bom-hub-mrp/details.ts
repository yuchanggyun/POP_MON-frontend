// GET /api/bom-hub-mrp/details — SS4(구매계획일자별) + SS5(자재집계상세) 통합. READ-ONLY.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryPoDates, queryItemDetails } from '../../../lib/mrp.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  const orderSeq = Number(Array.isArray(req.query.orderSeq) ? req.query.orderSeq[0] : req.query.orderSeq);
  const orderSerl = Number(Array.isArray(req.query.orderSerl) ? req.query.orderSerl[0] : req.query.orderSerl);
  if (!Number.isInteger(orderSeq) || orderSeq <= 0 || !Number.isInteger(orderSerl) || orderSerl <= 0) {
    return res.status(400).json({ ok: false, error: 'orderSeq/orderSerl 필수', code: 'BAD_PARAM' });
  }
  try {
    const pool = await getPool();
    const [poDates, details] = await Promise.all([
      queryPoDates(pool, orderSeq, orderSerl),
      queryItemDetails(pool, orderSeq, orderSerl),
    ]);
    return res.status(200).json({ ok: true, data: { poDates, details } });
  } catch (e: any) {
    console.error('[bom-hub-mrp/details]', e);
    return res.status(500).json({ ok: false, error: 'DB 조회 실패', code: 'DB_ERROR' });
  }
}
