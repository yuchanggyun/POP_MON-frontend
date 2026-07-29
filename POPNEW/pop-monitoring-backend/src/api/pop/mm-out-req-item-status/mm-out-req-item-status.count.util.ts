/**
 * ★ 사전 COUNT 게이트 (2003412 자재출고요청현황) — 2002757 과 같은 방식.
 *
 * 조회 전에 "이 조건이 몇 행을 적재할지" 먼저 센다. SP 실행시간은 적재 행수에
 * 선형(`T ≈ 0.73 + 0.00289 × 행수`)이므로, 행수를 미리 알면 시간을 미리 안다.
 *
 * ── 이 화면의 특이점 ────────────────────────────────────────────────
 * 3412 SP(`..._NewTestWorkOrd_WEB`)의 적재 WHERE(L749~819)는 **대부분이 주석 처리**돼
 * 살아있는 조건이 4개뿐이다:
 *     CompanySeq · ReqDate · ReqDateTo · FactUnit · WorkOrderNo
 * (2757 에 있는 `M.UseType <> 6044004` 조차 여기선 주석이다.)
 * 그래서 COUNT 도 이 4개만 받는다. 다른 조회조건을 여기에 추가하면 SP 와 모집단이
 * 달라져 COUNT 가 **과소**해지고 게이트가 뚫린다 — 조건을 늘리지 말 것.
 *
 * ── 정확도 실증 (.206/evdm, 2026-07-28) ──────────────────────────────
 * SP 본문 L639~747(FROM/JOIN) + L749~819(WHERE)를 **그대로 잘라내** COUNT 로 돌린
 * 전체판과 아래 축약판을 나란히 비교했다. 5개 조건 **전부 정확히 일치, 과소추정 0건.**
 *
 *   | 조건 | 전체조인 | 축약 | 전체ms | 축약ms |
 *   |---|---:|---:|---:|---:|
 *   | 2026-07 FU=4       |  2,452 |  2,452 | 142 | 115 |
 *   | 2026-02 FU=3       | 35,645 | 35,645 | 160 | 129 |
 *   | 2026-06 FU=2       | 18,433 | 18,433 | 153 | 123 |
 *   | 2026-07 전사업장    | 36,679 | 36,679 | 151 | 122 |
 *   | 2026-07-01~07 FU=4 |  1,487 |  1,487 | 144 | 112 |
 *
 * ── CompanySeq 는 리터럴 (2757 과 동일한 이유) ────────────────────────
 * 파라미터로 바꾸면 실행계획이 스캔으로 떨어진다. 2757 실측에서 동일 결과에
 * 433ms → 91,347ms(×211) 였다. sp_executesql 파라미터 스니핑으로도 메워지지 않았다.
 * 주입 위험 없음 — 코드 상수(숫자)이며 로드 시점에 정수인지 검사한다.
 */
import { MM_OUT_REQ_ITEM_STATUS_COMPANY_SEQ } from './mm-out-req-item-status.util';

if (!Number.isInteger(MM_OUT_REQ_ITEM_STATUS_COMPANY_SEQ)) {
  throw new Error(
    'MM_OUT_REQ_ITEM_STATUS_COMPANY_SEQ 는 정수여야 합니다 (COUNT SQL에 직접 삽입되는 값)',
  );
}

export const MM_OUT_REQ_ITEM_STATUS_COUNT_SQL = `
SELECT COUNT(*) AS n
  FROM _TPDMMOutReqM AS M WITH(NOLOCK)
  JOIN _TPDMMOutReqItem AS R WITH(NOLOCK)
       ON M.CompanySeq = R.CompanySeq AND M.OutReqSeq = R.OutReqSeq
  LEFT JOIN _TPDSFCWorkOrder AS WO WITH(NOLOCK)
       ON M.CompanySeq = WO.CompanySeq
      AND R.WorkOrderSeq = WO.WorkOrderSeq AND R.WorkOrderSerl = WO.WorkOrderSerl
  LEFT JOIN _TPDMMOutReqGood AS G WITH(NOLOCK)
       ON M.CompanySeq = G.CompanySeq AND M.OutReqSeq = G.OutReqSeq
      AND R.WorkOrderSeq = G.WorkOrderSeq AND R.WorkOrderSerl = G.WorkOrderSerl
  LEFT JOIN _TPDMPSDailyProdPlan AS PP WITH(NOLOCK)
       ON PP.CompanySeq = ${MM_OUT_REQ_ITEM_STATUS_COMPANY_SEQ}
      AND WO.ProdPlanSeq = PP.ProdPlanSeq
  LEFT JOIN evdm_TPDModelFromTo AS EM WITH(NOLOCK)
       ON EM.CompanySeq = ${MM_OUT_REQ_ITEM_STATUS_COMPANY_SEQ}
      AND WO.ProdPlanSeq = EM.ProdPlanSeq
  LEFT JOIN _TPJTWBS AS S WITH(NOLOCK)
       ON R.CompanySeq = S.CompanySeq AND R.PJTSeq = S.PJTSeq AND R.WBSSeq = S.WBSSeq
  LEFT JOIN _TPDMMOutReqItemOutCheck AS AA WITH(NOLOCK)
       ON R.CompanySeq = AA.CompanySeq
      AND R.OutReqSeq = AA.OutReqSeq AND R.OutReqItemSerl = AA.OutReqItemSerl
 WHERE M.CompanySeq = ${MM_OUT_REQ_ITEM_STATUS_COMPANY_SEQ}
   AND (@ReqDate     = '' OR M.ReqDate     >= @ReqDate)
   AND (@ReqDateTo   = '' OR M.ReqDate     <= @ReqDateTo)
   AND (@FactUnit    = 0  OR M.FactUnit     = @FactUnit)
   AND (@WorkOrderNo = '' OR WO.WorkOrderNo LIKE @WorkOrderNo + '%')
OPTION (RECOMPILE)
`;

/**
 * ★ OPTION (RECOMPILE) — 2757 과 같은 처방을 **미리** 건다.
 *   이 화면은 작업일 파라미터가 없어 지금은 터지지 않지만, `@ReqDate` 미지정 구간에서
 *   QA 가 **19,694ms** 를 측정했다(R04 Q1 부속). 같은 병리이므로 같은 처방이다.
 *   선택적 파라미터 관용구가 상수로 접히지 않아 술어가 조인 뒤로 밀리는 문제다.
 *
 * COUNT 자체의 실행 상한. 실측 최대 129ms(요청일 축)이므로 5초면 넉넉하다.
 */
export const MM_OUT_REQ_ITEM_STATUS_COUNT_TIMEOUT_MS = 5_000;
