// GET /api/bom-hub-pbom-add/add-candidates — 화면5 생산BOM추가
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryAddCandidates } from '../../../lib/bomHubPbomAdd.mjs';
import { assertGet, sendError, noStore } from './_shared';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!assertGet(req, res)) return;
  noStore(res);
  const t0 = Date.now();
  try {
    const pool = await getPool();
    const { rows, columns } = await queryAddCandidates(pool, req.query as any);
    return res.status(200).json({
      ok: true,
      data: { rows },
      meta: { elapsedMs: Date.now() - t0, rowCount: rows.length, columns },
    });
  } catch (e) { return sendError(res, e); }
}
