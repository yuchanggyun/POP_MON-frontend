// GET /api/bom-hub-emp-buy-status/rows — m1 Query (svc 2002876 m25)
//
// 🔴 필수: BizUnit·SpecSeq. 사양구조를 비우면 실측 108,411행 / 20,964ms 라 400 으로 거절한다.
// 🔴 플래그 4종(InOutCheckYN·POYn·IsStop·POchk)은 lib 이 항상 '0'/'1' 로 확정해 보낸다 —
//    빈 문자를 보내면 예외 없이 0행이 된다(실측).
// ★ 재정렬하지 않는다 — 원본 SP 정렬이 결정적임을 실측했다.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryRows, summarize } from '../../../lib/bomHubEmpBuyStatus.mjs';
import { assertGet, sendError, noStore } from './_shared';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!assertGet(req, res)) return;
  noStore(res);
  const t0 = Date.now();
  const { limit, ...query } = req.query as Record<string, any>;
  try {
    const pool = await getPool();
    const out = await queryRows(pool, query, { limit });
    return res.status(200).json({
      ok: true,
      data: { rows: out.rows },
      meta: {
        elapsedMs: Date.now() - t0,
        rowCount: out.rows.length,
        totalRowCount: out.totalRowCount,
        truncated: out.truncated,
        cap: out.cap,
        columns: out.columns,
        summary: summarize(out.rows),
        // 어떤 값으로 실제 조회했는지 노출한다 — 빈값 함정 때문에 "무엇을 보냈는가"가 곧 결과다
        sent: out.sentFields,
      },
    });
  } catch (e) { return sendError(res, e); }
}
