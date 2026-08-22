// GET /api/wms/trans — 수불 이력 조회(조회 전용).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { requireSession } from '../../../lib/erp/reqSession.mjs';
// @ts-ignore
import { queryTrans } from '../../../lib/wmsQuery.mjs';

// undefined=미지정(허용), null=비정수(400), number=정상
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
  const entryUser = optInt(req.query.entryUser);
  if (entryUser === null) return res.status(400).json({ ok: false, error: 'entryUser는 정수', code: 'BAD_PARAM' });
  const top = optInt(req.query.top);
  if (top === null) return res.status(400).json({ ok: false, error: 'top은 정수', code: 'BAD_PARAM' });

  try {
    const pool = await getPool();
    const rows = await queryTrans(pool, { locationSeq, itemSeq, entryUser, top });
    return res.status(200).json({ ok: true, data: { rows } });
  } catch (e) {
    console.error('[wms/trans]', e);
    return res.status(500).json({ ok: false, error: '조회 실패', code: 'DB_ERROR' });
  }
}
