// GET /api/bom-hub-mrp/codes — 콤보 3종 + 쓰기 게이트 상태. READ-ONLY.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryBizUnits, querySpecs } from '../../../lib/mrp.mjs';
// @ts-ignore
import { SERCH_FLAGS } from '../../../lib/mrpCodes.mjs';
// @ts-ignore
import { isWriteEnabled } from '../../../lib/ksXmlWrite.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  const bizUnit = Number(Array.isArray(req.query.bizUnit) ? req.query.bizUnit[0] : req.query.bizUnit ?? 0) || 0;
  try {
    const pool = await getPool();
    const [bizUnits, specs] = await Promise.all([queryBizUnits(pool), querySpecs(pool, bizUnit)]);
    return res.status(200).json({
      ok: true,
      data: { bizUnits, specs, serchFlags: SERCH_FLAGS, writeEnabled: isWriteEnabled() },
    });
  } catch (e: any) {
    console.error('[bom-hub-mrp/codes]', e);
    return res.status(500).json({ ok: false, error: 'DB 조회 실패', code: 'DB_ERROR' });
  }
}
