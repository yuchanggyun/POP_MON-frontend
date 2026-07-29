// GET /api/bom-hub-pbom-matout/{variant}/pbom — ★메인 조회 (svc 2003169 m1 | m5)
//   variant: 'std'(2003664 FrmPDGroupStructurePBOMMatOut_evdm)
//          | 'cp' (2003699 FrmPDGroupStructurePBOMMatOut_CP_evdm)
//
// 두 화면은 `_TCAPgmMethodItem` 64행 중 3행만 다른 쌍둥이라 라우트 1벌로 처리한다.
// SP 선택은 lib/bomHubPbomMatOutCodes.mjs 의 VARIANTS 맵이 담당한다.
//
// 🔴 좁힘 강제 — BizUnit / SpecSeq / OrderInfoSeq 3개 전부 필수(>0)
//    SP 의 #TMPPBOM 첫 쿼리가 세 키를 전부 `= @param`(0 허용 없음)으로 걸어
//    하나라도 빠지면 결과가 0행이 된다. 빈 화면을 주느니 400 으로 명확히 거부한다.
//    (역으로 이 좁힘 덕분에 메인 SP 자체는 안전하다 — 위험한 쪽은 order-infos 다)
//
// 🔴 정렬 — 원본 ORDER BY(SpecDetailName, SpecSerl, BOMLevel, BomOrderSerl)에
//    실 PK 의 **BomOrderSeq 가 빠져 있어** 동률이 생긴다. tie-breaker 를 보강하고
//    **절단(top-N)보다 먼저** 정렬한다. 안 그러면 매 호출마다 다른 행이 잘린다.
//    ⚠ SortKey(row_number 산출값)도 tie-break 가 없어 실행마다 달라질 수 있다 — 식별자로 쓰지 마라.
//
// ⚠ 성능 — `_SCOMProgressTracking` 이 `_TCOMSourceDaily`(3,024만행)를 WHILE 루프로 반복 조인한다.
//    타임아웃 90초 + 행 상한으로 방어하되, **행 상한은 전송량 보호일 뿐 DB 부하는 못 줄인다.**
//    실행시간은 미측정이다(READ-ONLY 규칙상 성능 측정용 EXEC 금지) — 운영 관찰이 필요하다.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../../lib/db.mjs';
// @ts-ignore
import { queryPbom } from '../../../../lib/bomHubPbomMatOut.mjs';
import { assertGet, sendError, noStore } from '../_shared';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!assertGet(req, res)) return;
  noStore(res);
  const t0 = Date.now();
  const { variant, limit, ...query } = req.query as Record<string, any>;
  try {
    const pool = await getPool();
    const out = await queryPbom(pool, variant, query, { limit });
    return res.status(200).json({
      ok: true,
      data: { workOrders: out.workOrders, rows: out.rows },
      meta: {
        elapsedMs: Date.now() - t0,
        variant: out.variant,
        rowCount: out.rows.length,
        totalRowCount: out.totalRowCount,
        truncated: out.truncated, // 조용한 절단 금지
        cap: out.cap,
        columns: out.columns,
        workOrderCount: out.workOrders.length,
      },
    });
  } catch (e) {
    return sendError(res, e);
  }
}
