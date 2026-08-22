// GET /api/wms/stock — 재고 조회(조회 전용).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { requireSession } from '../../../lib/erp/reqSession.mjs';
// @ts-ignore
import { queryStock } from '../../../lib/wmsQuery.mjs';

function optInt(v: any): number | undefined | null {
  if (v === undefined || v === '') return undefined;
  const n = Number(v);
  if (!Number.isInteger(n)) return null;
  return n;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  const sess = requireSession(req);
  if (!sess) return res.status(401).json({ ok: false, error: '로그인 필요', code: 'NO_SESSION' });

  const locationSeq = optInt(req.query.locationSeq);
  if (locationSeq === null) return res.status(400).json({ ok: false, error: 'locationSeq는 정수', code: 'BAD_PARAM' });
  const itemSeq = optInt(req.query.itemSeq);
  if (itemSeq === null) return res.status(400).json({ ok: false, error: 'itemSeq는 정수', code: 'BAD_PARAM' });
  let zone: string | undefined;
  if (req.query.zone !== undefined && req.query.zone !== '') {
    zone = String(req.query.zone);
    if (zone.length > 10) return res.status(400).json({ ok: false, error: 'zone 길이 초과', code: 'BAD_PARAM' });
  }

  try {
    const pool = await getPool();
    const rows = await queryStock(pool, { locationSeq, itemSeq, zone });
    return res.status(200).json({ ok: true, data: { rows } });
  } catch (e) {
    console.error('[wms/stock]', e);
    return res.status(500).json({ ok: false, error: '조회 실패', code: 'DB_ERROR' });
  }
}
