// GET /api/bom-hub-emp-buy-status/specs — 사양구조 목록 (사업부문별)
//
// ★ 화면8 전용 lib 을 새로 만들지 않는다 — 같은 SP(`Evdm_SPDSpecMQuery_WEB`)를 쓰는
//   화면6(원가조회)의 `querySpecs` 를 그대로 재사용한다(`search-first.md`, 중복 구현 금지).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { querySpecs } from '../../../lib/bomHubPbomCost.mjs';
import { assertGet, sendError, noStore } from './_shared';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!assertGet(req, res)) return;
  noStore(res);
  const t0 = Date.now();
  try {
    const pool = await getPool();
    const { rows, columns } = await querySpecs(pool, req.query as any);
    return res.status(200).json({
      ok: true,
      data: { rows },
      meta: { elapsedMs: Date.now() - t0, rowCount: rows.length, columns },
    });
  } catch (e) { return sendError(res, e); }
}
