// GET /api/bom-hub-option-master/structure — 화면10 사양옵션마스터 입력 (2003488, 조회 전용)
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryStructure } from '../../../lib/bomHubOptionMaster.mjs';
import { assertGet, sendError, noStore } from './_shared';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!assertGet(req, res)) return;
  noStore(res);
  const t0 = Date.now();
  try {
    const pool = await getPool();
    const { rows, columns } = await queryStructure(pool, req.query as any);
    return res.status(200).json({
      ok: true,
      data: { rows },
      meta: { elapsedMs: Date.now() - t0, rowCount: rows.length, columns },
    });
  } catch (e) { return sendError(res, e); }
}
