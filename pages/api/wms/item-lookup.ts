// GET /api/wms/item-lookup — 품목 검색(q) 또는 품목 위치 후보 조회(itemSeq). 조회 전용.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { requireSession } from '../../../lib/erp/reqSession.mjs';
// @ts-ignore
import { searchItems, findItemLocations } from '../../../lib/wmsQuery.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  const sess = requireSession(req);
  if (!sess) return res.status(401).json({ ok: false, error: '로그인 필요', code: 'NO_SESSION' });

  const q = req.query.q;
  const itemSeqRaw = req.query.itemSeq;

  try {
    const pool = await getPool();
    if (q !== undefined && q !== '') {
      const qStr = String(q);
      if (qStr.length < 2) return res.status(400).json({ ok: false, error: 'q는 2자 이상', code: 'BAD_PARAM' });
      const rows = await searchItems(pool, { q: qStr });
      return res.status(200).json({ ok: true, data: { rows } });
    }
    if (itemSeqRaw !== undefined && itemSeqRaw !== '') {
      const itemSeq = Number(itemSeqRaw);
      if (!Number.isInteger(itemSeq) || itemSeq <= 0) return res.status(400).json({ ok: false, error: 'itemSeq는 양의 정수', code: 'BAD_PARAM' });
      const rows = await findItemLocations(pool, { itemSeq });
      return res.status(200).json({ ok: true, data: { rows } });
    }
    return res.status(400).json({ ok: false, error: 'q 또는 itemSeq 필수', code: 'BAD_PARAM' });
  } catch (e) {
    console.error('[wms/item-lookup]', e);
    return res.status(500).json({ ok: false, error: '조회 실패', code: 'DB_ERROR' });
  }
}
