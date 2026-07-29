// GET /api/bom-hub-partbook/sub — 화면2 파트북관리
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryPartBookSub } from '../../../lib/bomHubPartBook.mjs';
import { assertGet, sendError, noStore } from './_shared';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!assertGet(req, res)) return;
  noStore(res);
  const t0 = Date.now();
  try {
    const pool = await getPool();
    const { rows, columns } = await queryPartBookSub(pool, req.query as any);
    return res.status(200).json({
      ok: true,
      data: { rows },
      meta: { elapsedMs: Date.now() - t0, rowCount: rows.length, columns },
    });
  } catch (e) { return sendError(res, e); }
}
