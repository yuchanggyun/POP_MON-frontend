// GET /api/bom-hub-pbom-cost/order-infos — m2a 수주정보 (svc 2002728 m1)
// 사업부문·사양구조 필수. 원본 화면6 에는 '출하완료제외' 위젯이 없어 기본은 전체('0')다.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryOrderInfos } from '../../../lib/bomHubPbomCost.mjs';
import { assertGet, sendError, noStore } from './_shared';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!assertGet(req, res)) return;
  noStore(res);
  const t0 = Date.now();
  try {
    const pool = await getPool();
    const { rows, columns } = await queryOrderInfos(pool, req.query as any);
    return res.status(200).json({
      ok: true,
      data: { rows },
      meta: { elapsedMs: Date.now() - t0, rowCount: rows.length, columns },
    });
  } catch (e) { return sendError(res, e); }
}
