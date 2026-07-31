// GET /api/bom-hub-pbom-add/pbom — ★m3 생산BOM 본체 (svc 2002876), 이 화면의 목적
//
// 🔴 `POStatus` 를 빼면 **예외 없이 0행**이다 — SP 가 ISNULL(POStatus,0) 로 0 을 만드는데
//    분기는 2000279001/2000279002 뿐이라 0 은 어디에도 없다. lib 가 기본값을 강제한다.
// ⚠ 성능 — 운영 실측 6,703행 / 8.6초. 좁혀도 크게 빨라지지 않는다(SP 구조 비용).
//    행 상한은 전송량 보호일 뿐이고 방어선은 타임아웃(120초)이다.
// ⚠ 정렬 — 원본이 결정적임을 실측했으므로 재정렬하지 않는다.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryPbom, summarize } from '../../../lib/bomHubPbomAdd.mjs';
import { assertGet, sendError, noStore } from './_shared';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!assertGet(req, res)) return;
  noStore(res);
  const t0 = Date.now();
  const { limit, ...query } = req.query as Record<string, any>;
  try {
    const pool = await getPool();
    const out = await queryPbom(pool, query, { limit });
    return res.status(200).json({
      ok: true,
      data: { rows: out.rows, summary: summarize(out.rows) },
      meta: {
        elapsedMs: Date.now() - t0, rowCount: out.rows.length,
        totalRowCount: out.totalRowCount, truncated: out.truncated,
        cap: out.cap, columns: out.columns,
      },
    });
  } catch (e) { return sendError(res, e); }
}
