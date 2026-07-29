// GET /api/bom-hub-pbom-matout/out-history — SSNew2 더블클릭 시 출고요청/출고 이력
//   svc 2003169 m4, DataBlock3, 결과셋 2개(Sheet1 + Sheet2)
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryOutHistory } from '../../../lib/bomHubPbomMatOut.mjs';
import { assertGet, sendError, noStore } from './_shared';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!assertGet(req, res)) return;
  noStore(res);
  const t0 = Date.now();
  try {
    const pool = await getPool();
    const { outReqHistory, matOutHistory } = await queryOutHistory(pool, req.query as any);
    return res.status(200).json({
      ok: true,
      data: { outReqHistory, matOutHistory },
      meta: {
        elapsedMs: Date.now() - t0,
        outReqCount: outReqHistory.length,
        matOutCount: matOutHistory.length,
      },
    });
  } catch (e) { return sendError(res, e); }
}
