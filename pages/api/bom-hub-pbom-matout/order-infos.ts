// GET /api/bom-hub-pbom-matout/order-infos — SS2 수주정보 (svc 2002728 m1)
//
// 🔴 SpecSeq 필수 — SP 가 `(@SpecSeq = 0 OR ...)` 패턴이라 0이면 전량 스캔이 된다.
//    LEFT JOIN 10개 + 상관 서브쿼리 3개(POCnt/PDCnt/IsCfm)가 붙어 있다.
// 🔴 InOutCheckYN 미지정 시 서버가 '1'(출하완료제외)을 강제한다.
//    원본 컨트롤 291 `txtInOutCheckYN` 의 DefaultValue='1' 을 재현하는 것이며,
//    빠뜨리면 결과가 전량으로 부풀어 오른다(2003774 선례).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryOrderInfos } from '../../../lib/bomHubPbomMatOut.mjs';
import { assertGet, sendError, noStore } from './_shared';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!assertGet(req, res)) return;
  noStore(res);
  const t0 = Date.now();
  try {
    const pool = await getPool();
    const { rows, columns, appliedInOutCheckYN } = await queryOrderInfos(pool, req.query as any);
    return res.status(200).json({
      ok: true,
      data: { rows },
      meta: {
        elapsedMs: Date.now() - t0, rowCount: rows.length, columns,
        appliedInOutCheckYN,  // 서버가 무엇을 적용했는지 노출 — 조용한 기본값 금지
      },
    });
  } catch (e) { return sendError(res, e); }
}
