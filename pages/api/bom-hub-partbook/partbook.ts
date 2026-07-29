// GET /api/bom-hub-partbook/partbook — m3a 파트북 본체 (svc 2003007 m1)
//
// 🔴 필수 등치조건은 BizUnit·OrderInfoSeq 다. ModelSeq/SerialNo 는 봉투에만 있고 WHERE 에 없다.
// ★★ 봉투 블록은 **DataBlock1** — 그리드 시트 1048 의 DataBlock2 가 아니다.
//    원본 Lua 가 ChangeDataBlockName() 으로 바꿔 보내기 때문이며, 시트를 따르면 조용한 0행이 된다.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryPartBook } from '../../../lib/bomHubPartBook.mjs';
import { assertGet, sendError, noStore } from './_shared';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!assertGet(req, res)) return;
  noStore(res);
  const t0 = Date.now();
  const { limit, ...query } = req.query as Record<string, any>;
  try {
    const pool = await getPool();
    const out = await queryPartBook(pool, query, { limit });
    return res.status(200).json({
      ok: true,
      data: { rows: out.rows },
      meta: {
        elapsedMs: Date.now() - t0, rowCount: out.rows.length,
        totalRowCount: out.totalRowCount, truncated: out.truncated,
        cap: out.cap, columns: out.columns,
      },
    });
  } catch (e) { return sendError(res, e); }
}
