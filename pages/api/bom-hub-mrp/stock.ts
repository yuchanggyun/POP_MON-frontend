// GET /api/bom-hub-mrp/stock?kind=rev|wh&itemNo=&bizUnit= — 재고 팝업 2종. READ-ONLY.
// rev: 리비전재고(2003700, EVDM_SDAItemRevStkQtyQuery — 접미어 절삭 SP 내장, agent3)
// wh : 창고재고(2003706, EVDM_SDAItemWHStkQtyQuery — 창고별 당일 실재고)
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryRevStock, queryWhStock } from '../../../lib/mrp.mjs';

function toInt(v: unknown): number {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n > 0 ? n : 0;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  const kind = String(Array.isArray(req.query.kind) ? req.query.kind[0] : req.query.kind ?? '');
  const itemNo = String(Array.isArray(req.query.itemNo) ? req.query.itemNo[0] : req.query.itemNo ?? '').trim();
  if (!['rev', 'wh'].includes(kind) || !itemNo || itemNo.length > 100) {
    return res.status(400).json({ ok: false, error: 'kind(rev|wh)/itemNo 필수', code: 'BAD_PARAM' });
  }
  const bizUnit = toInt(req.query.bizUnit);
  if (kind === 'wh' && !bizUnit) {
    return res.status(400).json({ ok: false, error: 'wh는 bizUnit 필수', code: 'BAD_PARAM' });
  }
  try {
    const pool = await getPool();
    const rows = kind === 'rev'
      ? await queryRevStock(pool, itemNo)
      : await queryWhStock(pool, bizUnit, itemNo);
    return res.status(200).json({ ok: true, data: { rows } });
  } catch (e: any) {
    console.error('[bom-hub-mrp/stock]', e);
    return res.status(500).json({ ok: false, error: 'DB 조회 실패', code: 'DB_ERROR' });
  }
}
