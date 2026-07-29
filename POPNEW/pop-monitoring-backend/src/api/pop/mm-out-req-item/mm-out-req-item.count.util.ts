/**
 * ★ 사전 COUNT 게이트 — 조회 전에 "이 조건이 몇 행을 만들지" 먼저 센다.
 *
 * ── 왜 필요한가 ──────────────────────────────────────────────────────
 * 고정 상한표(사업장별 기간 N일)는 **원리적으로 실패**했다. 밀도가 월·사업장별로
 * 최대 213배 흔들려, 어떤 표본으로 상수를 잡아도 다른 구간에서 빗나간다.
 * (R02: 상한을 정확히 지킨 조회가 FU=2 62.6초 / FU=3 84.8초로 타임아웃)
 *
 * 반면 SP 실행시간은 **적재 행수에 선형**이다 — `T ≈ 0.73 + 0.00289 × 행수`.
 * 그러니 행수를 **미리 알면** 시간을 미리 안다. 상수를 추정할 이유가 없다.
 *
 * ── 게이트가 성립하는 유일한 전제 ────────────────────────────────────
 *   **SP 반환행수 R ≤ 사전 COUNT L**
 * 이 부등식이 깨지면(=COUNT 과소추정) 게이트는 있으나 마나다. "여러 조건에서 값이
 * 같더라"는 증명이 아니므로, R>L 이 나올 수 있는 두 경로를 각각 닫았다.
 *
 * [경로 ①] 출력층 조인의 행 증식
 *   최종 SELECT(_WEB 사본 L1095/L1149)는
 *     `#TPDMMOutReq A LEFT JOIN _TDASMinor B ON B.CompanySeq=${MM_OUT_REQ_ITEM_COMPANY_SEQ} AND A.ProgStatusSeq=B.MinorSeq`
 *   이고 원래 있던 `AND B.MajorSeq = 6045` 는 **주석 처리돼 있다.** MinorSeq 가
 *   회사 안에서 유일하지 않으면 한 행이 여러 행으로 불어난다.
 *   → 실측(.206/evdm, 2026-07-28): CompanySeq=1 에서 MinorSeq 중복 **0건**,
 *      ProgStatusSeq 후보값 6036001~6036006 전부 매칭 1건.  ⇒ 증식 불가.
 *
 * [경로 ②] 아래 COUNT 가 **생략한** 적재 조인의 행 증식
 *   아래 SQL 은 적재 FROM/JOIN 중 마스터성 조인(_TDAItem·_TDADept·_TDAEmp·_TDAUnit·
 *   _TPDBaseProcess·_TDAFactUnit·_TPJTProject·_TPDBaseWorkCenter·_TDAWH·_TCAUser 등)을 뺐다.
 *   → SP 본문 L633~755(FROM/JOIN) + L757~825(WHERE)를 **그대로 잘라내** COUNT 로 돌린
 *      전체판과 값을 맞춰봤다. 7개 조건 중 6개 정확히 일치, 1개는 축약이 과대(안전).
 *      **과소추정 0건.**
 *
 *      | 조건 | 전체조인 COUNT | 축약 COUNT | 전체ms | 축약ms |
 *      |---|---:|---:|---:|---:|
 *      | 2026-07 FU=4  |  2,452 |  2,452 |   6,663 | 160 |
 *      | 2026-06 FU=2  | 18,433 | 18,433 |  47,800 | 310 |
 *      | 2026-03 FU=3  | 15,842 | 15,842 |  40,698 | 277 |
 *      | 2025-11 FU=10 |  1,293 |  1,293 |   3,758 | 180 |
 *      | 2026-02 1~4일 FU=3 |  0 |      0 |      43 |  50 |
 *      | 전사업장 2026-07 | 36,679 | 36,679 | 100,627 | 523 |
 *      | 자재명 'HOSE' 2026-07 FU=4 | 120 | 2,452 | 381 | 175 |
 *
 *   ★ 이 표가 축약의 근거다. 전체조인판은 정확하지만 100초가 걸려 게이트로 못 쓴다.
 *     축약판은 같은 값을 0.5초에 낸다.
 *
 * ── OPTION (RECOMPILE) 이 왜 붙어 있나 (지우지 말 것) ──────────────────
 * `(@P = '' OR col op @P)` 선택적 파라미터 관용구는 컴파일 시점에 상수로 접히지
 * 않는다. 그래서 `WO.WorkDate` 술어가 sargable 해지지 않고, 옵티마이저가
 * `_TPDMMOutReqItem`(990만행) 조인 **뒤로** 밀어버린다 → 작업일 조회는 결과가
 * 0행이어도 해당 사업장 전체를 훑는다.
 *
 *   .206/evdm 2026-07-29 실측 (사업장13 × 축2 × 창4 = **104건 전수**, 설계자1 R04 §1)
 *     base              : 최악 17,682ms (작업일 전사업장 1일, 적재 371행)
 *     OPTION(RECOMPILE) : 중앙 68ms / p90 186ms / **최악 327ms**  · 값 불일치 0건
 *
 *   RECOMPILE 은 파라미터를 상수로 접어 `IDX3_TPDSFCWorkOrder
 *   (CompanySeq,FactUnit,WorkDate)` seek 을 열어준다. **인덱스는 이미 있다.**
 *   컴파일 비용(≈수십 ms)은 이 이득에 비하면 무시할 수준이다.
 *
 * ★ 이 힌트를 제거하면 작업일 조회가 다시 상한(5,000ms)을 넘어 **전면 400** 이 된다.
 *   (QA R04 Q1: 제거 상태에서 FU=2 작업일 1일 = 적재 0행인데 9,830ms → 영구 400)
 *
 * ⚠ 앞선 판의 "최소 43ms · 최대 500ms" 주석은 **요청일 축 20표본만** 보고 쓴
 *   거짓 일반화였다. 작업일 축은 그때 한 번도 측정되지 않았다.
 *
 * ── 틀리는 방향 ──────────────────────────────────────────────────────
 * 조인이 필요한 조건(자재명·공정·프로젝트·워크센터명)을 뺐으므로 COUNT 는 항상
 * **실제 이상**이다. 게이트가 뚫리는 방향으로는 틀리지 않는다.
 * 대신 조건을 많이 좁힌 사용자가 억울하게 막힐 수 있다 — 그건 400 문구로 안내한다.
 */

import { MM_OUT_REQ_ITEM_COMPANY_SEQ } from './mm-out-req-item.util';

/**
 * SP 적재 SELECT INTO 의 FROM/JOIN 을 그대로 복제한 COUNT.
 *
 * ★ CompanySeq 는 **파라미터가 아니라 리터럴**이어야 한다 — 취향이 아니라 실측이다.
 *   한 번 `@CompanySeq` 파라미터로 바꿔봤다가 게이트 자체가 90초짜리가 됐다.
 *   (.206/evdm, 2026-07-28, 2026-02 FU=3 / 반환값은 세 방식 모두 35,645행으로 동일)
 *
 *     리터럴 1                    433ms
 *     DECLARE 지역변수         91,281ms   (×211)
 *     sp_executesql 파라미터   91,347ms   (×211)  ← mssql 드라이버의 실제 경로
 *
 *   CompanySeq 는 이 계열 테이블에서 클러스터드 키의 선두 컬럼이라 상수일 때만
 *   옵티마이저가 seek 을 고른다. 변수면 밀도 추정으로 떨어져 스캔한다.
 *   **파라미터 스니핑도 이 차이를 메우지 못했다** — 세 번째 줄이 그 증거다.
 *   정확도 문제가 아니라 순전히 실행계획 문제다.
 *
 *   주입 위험 없음: 아래 값은 사용자 입력이 아니라 코드 상수(숫자)다.
 *   그래도 문자열이 섞이는 변이를 막기 위해 로드 시점에 검사한다.
 */
if (!Number.isInteger(MM_OUT_REQ_ITEM_COMPANY_SEQ)) {
  throw new Error(
    'MM_OUT_REQ_ITEM_COMPANY_SEQ 는 정수여야 합니다 (COUNT SQL에 직접 삽입되는 값)',
  );
}

export const MM_OUT_REQ_ITEM_COUNT_SQL = `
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
       ON PP.CompanySeq = ${MM_OUT_REQ_ITEM_COMPANY_SEQ} AND WO.ProdPlanSeq = PP.ProdPlanSeq
  LEFT JOIN evdm_TPDModelFromTo AS EM WITH(NOLOCK)
       ON EM.CompanySeq = ${MM_OUT_REQ_ITEM_COMPANY_SEQ} AND WO.ProdPlanSeq = EM.ProdPlanSeq
  LEFT JOIN _TPDMMOutReqItemOutCheck AS AA WITH(NOLOCK)
       ON R.CompanySeq = AA.CompanySeq
      AND R.OutReqSeq = AA.OutReqSeq AND R.OutReqItemSerl = AA.OutReqItemSerl
  LEFT JOIN EVDM_TPDMMOutReqItemOutStop AS BB WITH(NOLOCK)
       ON R.CompanySeq = BB.CompanySeq
      AND R.OutReqSeq = BB.OutReqSeq AND R.OutReqItemSerl = BB.OutReqItemSerl
  LEFT JOIN _TPJTWBS AS S WITH(NOLOCK)
       ON R.CompanySeq = S.CompanySeq AND R.PJTSeq = S.PJTSeq AND R.WBSSeq = S.WBSSeq
 WHERE M.CompanySeq = ${MM_OUT_REQ_ITEM_COMPANY_SEQ}
   AND M.UseType <> 6044004
   AND (@ReqDate       = '' OR M.ReqDate       >= @ReqDate)
   AND (@ReqDateTo     = '' OR M.ReqDate       <= @ReqDateTo)
   AND (@FactUnit      = 0  OR M.FactUnit       = @FactUnit)
   AND (@OutReqNo      = '' OR M.OutReqNo    LIKE RTRIM(@OutReqNo) + '%')
   AND (@DeptSeq       = 0  OR M.DeptSeq        = @DeptSeq)
   AND (@EmpSeq        = 0  OR M.EmpSeq         = @EmpSeq)
   AND (@UseType       = 0  OR M.UseType        = @UseType)
   AND (@IsReturn      = '' OR M.IsReturn       = @IsReturn)
   AND (@WorkOrderNo   = '' OR WO.WorkOrderNo LIKE @WorkOrderNo + '%')
   AND (@WorkDate      = '' OR WO.WorkDate     >= @WorkDate)
   AND (@WorkDateTo    = '' OR WO.WorkDate     <= @WorkDateTo)
   AND (@ProdPlanNo    = '' OR PP.ProdPlanNo LIKE @ProdPlanNo + '%')
   AND (@WorkCenterSeq = 0  OR R.WorkCenterSeq  = @WorkCenterSeq)
   AND (@ModelFrom     = 0  OR @ModelFrom      <= EM.ModelTo)
   AND (@ModelTo       = 0  OR @ModelTo        >= EM.ModelFrom)
OPTION (RECOMPILE)
`;

/**
 * COUNT 자체의 실행 상한. 실측 최대 274ms이므로 5초면 충분히 넉넉하다.
 * 게이트가 본 조회보다 오래 걸리면 게이트의 의미가 없다.
 */
export const MM_OUT_REQ_ITEM_COUNT_TIMEOUT_MS = 5_000;

/**
 * 스캔폭 W — **필터 전 중간행수**. 작업일 축에서 SP 비용을 지배하는 변수다.
 *
 * 적재 FROM 중 `M ⋈ R` 만 남기고 M/R 레벨 술어만 적용한다.
 * `WO`·`PP`·`EM` 술어는 **일부러 뺀다** — 그것들이 걸러지기 *전*의 폭이 곧 SP 가 만지는 양이다.
 * (작업일만 준 조회는 적재 결과가 0행이어도 여기서 181만 행이 나온다. 그게 11.6초의 정체다)
 *
 * 실측 비용 [.206/evdm 2026-07-29, 설계자1 R04 §3-4]: 6 ~ 144 ms.
 * L COUNT 와 합쳐도 게이트 총비용 0.5초 미만이다.
 */
export const MM_OUT_REQ_ITEM_SCAN_WIDTH_SQL = `
SELECT COUNT(*) AS n
  FROM _TPDMMOutReqM AS M WITH(NOLOCK)
  JOIN _TPDMMOutReqItem AS R WITH(NOLOCK)
       ON M.CompanySeq = R.CompanySeq AND M.OutReqSeq = R.OutReqSeq
 WHERE M.CompanySeq = ${MM_OUT_REQ_ITEM_COMPANY_SEQ}
   AND M.UseType <> 6044004
   AND (@ReqDate       = '' OR M.ReqDate      >= @ReqDate)
   AND (@ReqDateTo     = '' OR M.ReqDate      <= @ReqDateTo)
   AND (@FactUnit      = 0  OR M.FactUnit      = @FactUnit)
   AND (@OutReqNo      = '' OR M.OutReqNo   LIKE RTRIM(@OutReqNo) + '%')
   AND (@DeptSeq       = 0  OR M.DeptSeq       = @DeptSeq)
   AND (@EmpSeq        = 0  OR M.EmpSeq        = @EmpSeq)
   AND (@UseType       = 0  OR M.UseType       = @UseType)
   AND (@IsReturn      = '' OR M.IsReturn      = @IsReturn)
   AND (@WorkCenterSeq = 0  OR R.WorkCenterSeq = @WorkCenterSeq)
OPTION (RECOMPILE)
`;

/** W 측정의 실행 상한. 실측 최대 144ms — 1초면 충분하고, 넘으면 뭔가 잘못된 것이다. */
export const MM_OUT_REQ_ITEM_SCAN_WIDTH_TIMEOUT_MS = 2_000;
