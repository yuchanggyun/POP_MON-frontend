// breakerInventory.mjs
// 브레이커 외주 공정별 재고 — 순수 매핑 + .206 read-only 집계 쿼리.
// 확정 SQL/매핑 출처: frontend/analysis/breaker-inventory-verified.md + .tmp/breaker_rework_findings.md (2026-07-01 재설계).
// compat-100 제약: TRY_CONVERT/IIF/CONCAT/STRING_AGG/STRING_SPLIT/LEAD/LAG 금지.
// 전부 파라미터 바인딩(request.input). 문자열 보간 금지. SELECT-only.
//
// ── 2026-07-01 REWORK (사용자 LOCKED) ─────────────────────────────────────────
// 진행대기 = 생산계획(WO 입고) 기준, "재고가 업체에 이동했고 작업 안 한 수량". per (연삭품번 revision, PlanNo):
//   가공(256)   = 지시256 − 입고256                (WO 작업지시 − 가공완료 생산입고)
//   열처리(257) = 입고256 − 입고257                (가공완료가 미성에 입고됨 − 열처리완료 입고)
//   연삭(258)   = 입고257 − 입고258                (열처리완료가 신진에 입고됨 − 연삭완료 입고)
// 각 값은 per-PlanNo 0 floor 후 (연삭품번 revision)별 합산 = 셀. drilldown = 그 per-PlanNo 행 → Σ==셀(정확).
// 연삭품번 = 생산계획 root(SMSource=6054001, AssetSeq=4) ItemNo, FULL 리비전(B032-1001F/G/J 별도 행, base 접기 없음).
//   256/257 WO는 SemiPlan 자식 계획(XP-AB 반제품)에, 258 WO는 root 계획에 존재. ProdPlanNo 문자열 공유.
// 완성재고 = ATT 제품자재창고(WH3) 실재고 ∩ 258 최종부품 (기존 유지).
//
// ── 2026-07-02 STAGE A 보정 (red-team 감사 C1/C2/C3/M1/M2/M3/M6/M7/M10 대응) ──
// 1) 입고는 물리적 사실 (M1): 취소지시(IsCancel='1') 하의 생산입고도 입고로 집계.
//    IsCancel은 지시수량(OrderQty)에만 적용 — 취소 WO의 지시는 0, 입고는 그대로.
// 2) 하류증거 단조 보정 (C1/C2 — 창고 실물 대비 검증된 R-C 규칙):
//    연삭 입고는 열처리·가공 통과의 물리적 증거 → g257' = max(g257, g258), g256' = max(g256, g257').
//    가공대기 = max(0, 지시256−g256'), 열처리대기 = g256'−g257'(≥0), 연삭대기 = g257'−g258(≥0).
//    스킵기록 롯트(연삭입고만 존재)의 상류 유령 대기가 0이 된다. floor@0은 보정 이후에만 적용.
// 3) 스코프 (C3/M2/M3): EXISTS(SemiPlan) 필터 제거(자식없는 root의 직결 WO 포함),
//    in-flight 필터 제거(전 플랜 집계 — 완료 롯트는 보정 후 자연히 0). 전 연삭품번 유니버스 행(allWan) 제공.
// 4) negativeReport (M7): 전 플랜 스케일, 단조보정 전 원시 음수 전량 보고 (in-flight 필터로 은닉 금지).
// 5) 완성재고 전용 행 기종 (M6): wanNo 품목 자신의 _TDAItemClass→_TDAUMinor 마스터 기종 사용.
// ※ 258단독 플랜(지시258만 존재)의 미결 backlog 수량은 상류입고 증거가 없어 대기수량에 가산하지 않음
//    (행으로는 표시됨 — 수량 반영은 업무 결정 필요, INTEGRITY_REPORT Q3 참고).
//
// ── 2026-07-02 STAGE B 보정 (red-team 감사 C4/C5/C6/M4/M5/M8 — 단가·금액 경로) ──
// 1) 단가 경로 단일화 (C4/M8): effUnit(셀 금액/수량 블렌드) 폐지. 매트릭스 셀·byPlan·트레이스 행
//    모두 동일 리졸버(resolvePrice + buildRawUnitByWan) 사용 → Σ(드릴다운)==셀 (단독·누적 모두 정확).
// 2) 결정적 단가규칙 (C6/M8): 후보 = (CustSeq,ItemSeq,ProcSeq) 일치 + IsStop<>'1' + Price NOT NULL.
//    유효창 StartDate<=refDate<=EndDate, refDate = WorkDate 우선 → 오늘(asOf) 폴백.
//    선택 = StartDate 최신 우선, 동률 시 MIN(Price). 무순서 arr[0] 폴백 금지, 만료단가 적용 금지
//    (어느 refDate에도 유효창 없으면 미가격 = null).
// 3) 0원 블렌드 금지 (C5/M4): 누적금액은 필요한 전 단계(자기 공정+상류) 단가가 전부 있는 행만 산정.
//    하나라도 결측이면 그 행 누적 = null, 수량은 셀 unpricedQty(미가격 수량)로 명시 보고 — 0원 흡수 금지.
// 4) 완성재고 재고금액: 수량 × 누적 외주가공비(가공+열처리+연삭 대표단가 합, 동일 리졸버).
//    장부 재고금액(_Amt)이 아닌 외주 누적원가 기준 — 리드 결정. 3단가 미비 품목은 미가격으로 보고.
// 5) 드릴다운 공정품번: 각 공정 행은 그 공정 산출품목(WO GoodItemSeq)의 품번/품명을 표시
//    (가공=XP-AB 가공품, 열처리=열처리품, 연삭=연삭품번). 연삭품번은 wanNo 필드로 병기.
// 6) trace model 필터 (M5): wanNo 없는 호출도 셀 표시 기종(대표 파워셀 기종 우선)과 동일 소스로 매칭.
//
// ── 2026-07-03 FOSSIL RULES R1/R2/R3 (근거: .tmp/fossil/FOSSIL_VERDICT.md §iv + WAREHOUSE_RECON.md) ──
// R1 — 266 번들 입고 = 열처리 크레딧 (엔진 결함 수정, 무조건 적용):
//   266 = "ATT 외주가공+열처리" 번들 공정(_TPDBaseProcess 실측). 266 WO의 생산입고는 가공(256)과
//   열처리(257) 양쪽 크레딧 — g257eff = g257 + g266 (지시는 현행대로 가공(256) 컬럼 귀속 유지).
//   구식 폴드(266→256 입고만)는 열처리 기록이 존재하는 6,664개를 가짜 열처리대기로 제조했음.
//   단조보정 체인은 그대로: g257' = max(g257eff, g258), g256' = max(g256, g257').
//   INTEGRITY_REPORT Q1 결정 근거: Lens B(_TPDBaseProcess) + Lens C(266 GoodItemSeq=연삭품번, H-품번 체인).
// R2 — 기록잔재(취소마감) 분리: lot 수취(256/266 입고) 전량이 IsCancel='1' WO 귀속 AND
//   하류(257/258) WO 기록 전무 → isFossil=true (reason 'cancelled'). WO 취소가 사실상의 계획 마감 수단.
// R3 — 기록잔재(방치) 라벨: R2가 아니고 lot 최종 터치(전 WO의 최대 WorkDate) ≤ 2013-12-31 →
//   isFossil=true (reason 'aged'). 컷은 2013 고정 — 2022~24 제2화석층은 실물 혼재 36%라 자동 숨김 금지
//   (w4 실측: rolling 컷 확장 시 연삭 실물 1,044개 오은닉).
// 분리이지 삭제가 아님: fossil lot은 기본 집계(cells/summary)에서 제외하되 fossilReport로 항상 노출,
//   includeFossil=true(화면 토글 "기록잔재 포함") 시 포함 집계 + byPlan/trace 행에 isFossil 배지.
//   R2/R3은 가공·열처리·연삭 전 컬럼에 일관 적용(연삭대기에도 적용해야 15,879→5,965 수렴 — RECON §1).
//   셀==Σ드릴다운 불변식은 두 토글 상태 모두 성립(matrix/trace가 동일 includeFossil 게이트 공유).
//   창고 대사 검증: 기본 뷰 열처리 1,450 vs 미성(WH214) 실물 906 (1.6배), 연삭 5,965 vs 신진+지큐 2,447 (2.4배).
//
// ── 2026-07-03 C1 실증/기록만 분리 + RC8b 기록잔재(하류완결) (근거: .tmp/ys/YEONSAK_VERDICT.md
//    + BASIS_COMPARE.md + GAP_LOTS.md + YEONSAK_BRIDGE.md — 3렌즈 bit-exact 검증) ──────────────
// 업무 규칙(사용자 확정 2026-07-03): "실제 창고에 존재하는 수량만큼만 작업이 진행 가능하다"
//   → 실행가능 대기 = 창고 실물이 상한. 셀은 실증(backed)을 주 숫자로, 초과분은 '기록만(paper)'으로
//   분리 표기(감춤 금지 — n+m=N 이라 셀==Σ드릴다운 불변식 공존, BASIS_COMPARE §5 C1 채택).
// C1 — 열처리(257)/연삭(258) 셀 분리: 품목(이전공정품번)별 외주창고 실물(STAGE_WH)을 그 품목의
//   lot 들에 newest-first(lot lastTouch desc, tie PlanNo desc, tie key desc — 결정적) 배분.
//   근거: FIFO 소비 하에서 잔존 실물은 최신 lot 귀속 가정 (YEONSAK_VERDICT Caveat ② — lot 귀속은
//   구조적 근사, 품목·층 합계는 가정 무관 정확). row.backedQty ≤ pendingQty, paperQty = 나머지.
//   Σ_품목 backed == Σ_품목 min(화면, 실물) == warehouseActual.matchQty (구조적 동치).
//   가공(256)은 창고 매핑이 없어(소재 추적 불가) 분리 제외 유지.
// RC8b — 기록잔재(하류완결 'downstream') 자동분리 (연삭 258 컬럼 한정):
//   lot 이 (i) 하류완결 증거 수량충분: 그 연삭품번의 완성창고(WH3+불용) 도착(E1) 또는 파워셀
//   조립소비(E2)가 lot 최종활동일 '이후'에 lot 전량 이상 실측 — GAP_LOTS 증거 정의 E1s∪E2s,
//   (ii) lot 최종활동(lastTouch) ≤ 2024-12-31 (era 가드 — 2025~26 현행 기록시차는 분리 금지,
//   살아있는 운영신호), (iii) 실물 하한 보전(floor): 품목 내 오래된 lot 부터 분리하되 잔존 장부가
//   실물 아래로 내려가면 skip (lot 원자성) — 오분리(실물 은닉) 0 을 구조적으로 보장.
//   평가 실측(GAP_LOTS §3): RC8b 분리 2,007 → 연삭 기본뷰 5,965→3,958, matched 2,521 전량 보존,
//   오분리 0. 나이브 증거 규칙(RC1~3)·era 단독(RC0)은 오분리 1,185~2,081 로 금지.
//   R2/R3 와 동일 문법: 기본뷰 제외(분리이지 삭제 아님), fossilReport 항상 노출, includeFossil
//   토글로 복구, byPlan/trace 행 fossilReason='downstream' 배지. 단, R2/R3 와 달리 lot 전체가
//   아니라 '연삭(258) 컬럼 기여분만' 분리 — 같은 lot 의 가공/열처리 대기는 유지 (verdict 의 규칙
//   조작화가 연삭 한정이므로; 열처리는 대응 증거 조작화 미정의라 R2/R3 만 적용, 문서화).
//
// ── 2026-07-02 PERF (조회속도 — 값 비트동일 보장, 의미 변경 없음) ─────────────
// 1) SQL_COMPLETED: g258 CTE 선제 한정 — WH3 이동이력 2.6M행 전량 집계가 3.7s 원인.
//    258 산출품으로 prev/mov 입력 선필터(최종 조인에서 어차피 탈락할 행만 제거) → ~1.0s, 실측 IDENTICAL.
// 2) SQL_PLAN_PROC gin: WHERE G.CompanySeq=@CompanySeq 푸시다운(조인이 이미 @CompanySeq 한정 — 결과 동일).
// 3) 서버 캐시(cachedFetch): 마스터 10분(단가/워크센터/파워셀BOM/유니버스), 라이브 20초(plan·완성재고).
//    트레이스가 매트릭스와 동일 캐시 스냅샷을 공유 → 드릴다운 Σ == 표시 셀 일관성 강화.
//    매트릭스 결과 캐시(25초 TTL + stale-while-revalidate)는 API 레이어(matrix.ts) 담당.
import { sql } from './db.mjs';

/** 공정 코드 → 화면 공정명. 256 가공 / 257 열처리 / 258 연삭 / 266 가공+열처리(번들). */
export const PROC_MAP = { 256: '가공', 257: '열처리', 258: '연삭', 266: '가공+열처리' };

/** 매트릭스 표시 대상 공정(번들 266은 가공으로 폴딩). */
export const PROC_SEQS = [256, 257, 258];

/** 공정 순서(이전공정 라벨용): 가공 → 열처리 → 연삭. */
export const PREV_PROC_LABEL = { 256: '작업지시', 257: '가공완료입고', 258: '열처리완료입고' };
export const THIS_PROC_LABEL = { 256: '가공완료입고', 257: '열처리완료입고', 258: '연삭완료입고' };

/**
 * 완성재고(finished-stock) 가상 컬럼 키. 실제 ProcSeq가 아니라 "연삭 완료 후 자사 제품자재창고 실재고"를
 * 표시하는 화면 전용 라벨. drilldown/matrix에서 proc==='완성'으로 분기.
 */
export const COMPLETED_PROC = '완성';

/**
 * ATT 제품자재창고(자사 product/material warehouse) WHSeq.
 * 검증(.206, 2026-07-01): _TDAWH CompanySeq=1, BizUnit=5(ATT), FactUnit=4, CommissionCustSeq=0(자사),
 * IsNotUse='0', SMWHKind=8002001, WHName='ATT제품자재창고'. 유일 활성 후보(불용 2189 제외).
 * 여기 실재고 중 258(연삭) 산출 최종부품 = 완성재고.
 */
export const ATT_PRODUCT_WHSEQ = 3;

/**
 * [2026-07-03 사용자 지시] '_불용' 접미 창고도 완성재고 스캔에 포함 — ATT(BizUnit=5/FactUnit=4)
 * 소속 불용창고 전수(.206 실측): 2189 제품자재_불용 / 2299 미성외주_불용 / 2300 신진외주_불용 /
 * 2354 부품배관_불용 / 2885 서비스_불용 (SMWHKind=8002026).
 * 258 산출품 실재고는 2189에만 존재(225개/52품목, 07-03 실측); 나머지는 0이지만 미래 안전을 위해
 * 스캔 포함(258 교집합이라 비브레이커 재고는 자동 배제). 불용창고분은 disusedQty로 분리 표기.
 * 2299/2300 의 가공·열처리 산출품(재공 33+173개)은 대기 컬럼(plan-flow)과 이중계상 금지 —
 * disusedWipReport 로만 노출.
 */
export const ATT_DISUSED_WHSEQS = [2189, 2299, 2300, 2354, 2885];

/** 266(가공+열처리 번들) WO의 지시/대표행은 가공(256) 컬럼으로 접는다.
 *  [2026-07-03 R1 — Q1 결정 완료] 266 = "ATT 외주가공+열처리" 번들(_TPDBaseProcess 실측).
 *  입고(GoodIn)는 폴드로 가공(256) 크레딧 + 추가로 열처리(257) 크레딧(stats.g266 → computePending).
 *  즉 266 입고 완료 lot 의 물량은 열처리대기가 아니라 연삭대기로 표출된다(물리적 사실). */
const FOLD_PROC = { 266: 256 };
const foldProc = (p) => (FOLD_PROC[p] != null ? FOLD_PROC[p] : p);

/** R3 에이징 컷오프(고정): lot 최종 터치 ≤ 이 날짜 → 기록잔재(방치).
 *  2013 고정 이유: 2022~24 "제2화석층"(2,935개)은 실물 혼재율 ~36%라 자동 숨김 절대 금지
 *  (WAREHOUSE_RECON §4-5: rolling 컷 확장 시 연삭 실물 1,044개 오은닉 실측). */
export const FOSSIL_AGED_CUTOFF = '20131231';

/**
 * lot(생산계획) 기록잔재(fossil) 분류 — R2/R3 (FOSSIL_VERDICT §iv, WAREHOUSE_RECON 재현 검증).
 * R2 'cancelled' (취소마감 잔재): 수취(256/266 입고) > 0 이고 그 전량이 IsCancel='1' WO 귀속이며
 *   하류(257/258) WO 기록이 전무한 lot. (하류 WO가 없으면 하류 입고도 구조적으로 없음 — gin은 WO 경유.)
 * R3 'aged' (방치 잔재): R2가 아니고, 전 WO(취소 포함, 전 공정)의 최대 WorkDate ≤ FOSSIL_AGED_CUTOFF.
 *   WorkDate 전무(lastTouch '') lot 은 aged 판정하지 않는다(현행 WIP 오분류 방지 — 날짜 단독 컷 금지).
 * @param {{stats?: {recv:number, recvCancelled:number, has257WO:boolean, has258WO:boolean, lastTouch:string}}} plan
 * @returns {'cancelled'|'aged'|null} fossil 사유 (fossil 아니면 null)
 */
export function classifyFossil(plan) {
  const s = plan && plan.stats;
  if (!s) return null;
  const recv = num(s.recv);
  const isR2 = recv > 1e-9 && num(s.recvCancelled) >= recv - 1e-9 && !s.has257WO && !s.has258WO;
  if (isR2) return 'cancelled';
  const last = String(s.lastTouch || '').trim();
  if (last && last <= FOSSIL_AGED_CUTOFF) return 'aged';
  return null;
}

/** RC8b era 가드: lot 최종활동(lastTouch) ≤ 이 날짜인 lot 만 하류완결 분리 후보.
 *  2025~26 현행 gap(실측 1,168)은 '닫히는 중인 기록시차'와 '형성 중 화석'의 혼합 —
 *  자동 분리하면 살아있는 운영신호를 죽인다 (GAP_LOTS §3 판정 4). */
export const DOWNSTREAM_ERA_CUTOFF = '20241231';

/** STAGE_WH 중 불용 창고(공정별) — 불용 소재 실물을 '진행 가능'으로 오독 방지용 분리 표기 소스. */
export const STAGE_WH_DISUSED = { 257: [2299], 258: [2300] };

/**
 * [RC8b] 이벤트 스트림에서 기준일 d0 '이후'(strict >) 물량 합. (순수 함수 — 단위 테스트 대상.)
 * GAP_LOTS 증거 정의와 동일: lot 최종활동일 이후의 양수 이벤트만 인정 (y3_analyze.py sum_after 재현).
 * @param {Array<[string, number]>|null} events [YYYYMMDD, qty] 목록
 * @param {string} d0 기준일(YYYYMMDD, lot lastTouch)
 * @returns {number}
 */
export function sumEventsAfter(events, d0) {
  if (!events || !events.length) return 0;
  const base = String(d0 || '');
  let s = 0;
  for (const ev of events) {
    const d = String(ev[0] || '');
    const q = num(ev[1]);
    if (d > base && q > 0) s += q;
  }
  return s;
}

/**
 * [C1] 품목(이전공정품번)별 창고 실물을 lot 에 newest-first 배분. (순수 함수 — 단위 테스트 대상.)
 * 배분 순서: lastTouch desc → planNo desc → key desc (결정적 — SQL 행순서 무관).
 * 근거: FIFO 소비 하에서 잔존 실물은 최신 lot 귀속 가정 (YEONSAK_VERDICT Caveat ② — 구조적 근사;
 * 품목 합계 Σbacked = min(실물, Σ대기) 는 가정 무관 정확 = matchQty 와 동치).
 * prevSeq 가 null 인 entry(이전공정품번 미해석)는 실물 매칭 불가 → backed 0.
 * @param {Array<{key:string, prevSeq:number|null, pendingQty:number, lastTouch:string, planNo:string}>} entries
 * @param {Map<number, number>} physByItem 품목별 창고 실재고
 * @returns {Map<string, number>} key → backedQty (0 ≤ backed ≤ pendingQty)
 */
export function allocateBackedNewestFirst(entries, physByItem) {
  const out = new Map();
  const byItem = new Map();
  for (const e of entries || []) {
    out.set(e.key, 0);
    if (e.prevSeq == null) continue;
    let a = byItem.get(e.prevSeq);
    if (!a) { a = []; byItem.set(e.prevSeq, a); }
    a.push(e);
  }
  const newestFirst = (a, b) => {
    const la = String(a.lastTouch || ''), lb = String(b.lastTouch || '');
    if (la !== lb) return la < lb ? 1 : -1;
    const pa = String(a.planNo || ''), pb = String(b.planNo || '');
    if (pa !== pb) return pa < pb ? 1 : -1;
    return a.key < b.key ? 1 : a.key > b.key ? -1 : 0;
  };
  for (const [prevSeq, arr] of byItem) {
    let rem = physByItem ? num(physByItem.get(prevSeq)) : 0;
    if (rem <= 0) continue;
    arr.sort(newestFirst);
    for (const e of arr) {
      if (rem <= 0) break;
      const c = Math.min(num(e.pendingQty), rem);
      out.set(e.key, c);
      rem -= c;
    }
  }
  return out;
}

/**
 * [RC8b] 기록잔재(하류완결) 분리 판정 — 실물 하한 보전(floor-protected) 규칙. (순수 함수.)
 * y4_rules2.py floor_rule('RC8b') 재현: per 품목(prevSeq), 오래된 lot 부터(lastTouch asc,
 * planNo asc, key asc), ① 증거충분(E1s∪E2s: e1After 또는 e2After ≥ lot 전량−0.5) ∧
 * ② era(lastTouch ≤ DOWNSTREAM_ERA_CUTOFF) ∧ ③ 잔존 장부가 실물 아래로 내려가지 않는 lot 만
 * 분리(skip 은 continue — 더 작은 후속 lot 은 계속 시도, lot 원자성). 품목 초과분이 없으면
 * (Σ대기 ≤ 실물+0.5) 그 품목은 전 lot 잔존. 오분리(Σmin 실물커버 손실) 0 을 구조적으로 보장.
 * @param {Array<{key:string, prevSeq:number|null, pendingQty:number, lastTouch:string, planNo:string,
 *                e1After:number, e2After:number}>} lots 기본뷰(R2/R3 제외 후) 연삭대기 lot
 * @param {Map<number, number>} physByItem 품목별 stage-258 창고 실재고
 * @returns {Map<string, {e1After:number, e2After:number}>} 분리 lot key → 증거 요약
 */
export function computeDownstreamSeparation(lots, physByItem) {
  const byItem = new Map();
  for (const L of lots || []) {
    const k = L.prevSeq == null ? null : L.prevSeq;
    let a = byItem.get(k);
    if (!a) { a = []; byItem.set(k, a); }
    a.push(L);
  }
  const oldestFirst = (a, b) => {
    const la = String(a.lastTouch || ''), lb = String(b.lastTouch || '');
    if (la !== lb) return la < lb ? -1 : 1;
    const pa = String(a.planNo || ''), pb = String(b.planNo || '');
    if (pa !== pb) return pa < pb ? -1 : 1;
    return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
  };
  const out = new Map();
  for (const [prevSeq, arr] of byItem) {
    const p = prevSeq == null ? 0 : (physByItem ? num(physByItem.get(prevSeq)) : 0);
    let rem = 0;
    for (const L of arr) rem += num(L.pendingQty);
    if (rem <= p + 0.5) continue; // 초과분 없음 — 분리 불가 (전량 실물 커버)
    arr.sort(oldestFirst);
    for (const L of arr) {
      const q = num(L.pendingQty);
      if (!(num(L.e1After) >= q - 0.5 || num(L.e2After) >= q - 0.5)) continue; // 증거충분 아님
      if (!(String(L.lastTouch || '') <= DOWNSTREAM_ERA_CUTOFF)) continue;     // era 가드 (2025~ 잔존)
      if (rem - q < p - 0.5) continue; // 실물 하한 보전 — 이 lot 을 빼면 실물 미달 (원자성 skip)
      out.set(L.key, { e1After: num(L.e1After), e2After: num(L.e2After) });
      rem -= q;
    }
  }
  return out;
}

/**
 * [C1 보조] 불용창고 실물의 matched 기여분 = Σ_품목 [min(화면,실물) − min(화면, 실물−불용)].
 * "불용 소재 실물이 '진행 가능 실증'으로 읽히는 양" — 카드 툴팁 오독 방지 표기용 (YEONSAK_BRIDGE §3-1).
 * @param {Map<number,number>} screenByItem 품목별 화면 대기
 * @param {Map<number,number>} physByItem 품목별 전체 실재고 (불용 포함)
 * @param {Map<number,number>} disusedByItem 품목별 불용창고 실재고
 * @returns {number}
 */
export function disusedMatchSum(screenByItem, physByItem, disusedByItem) {
  if (!screenByItem || !physByItem || !disusedByItem || disusedByItem.size === 0) return 0;
  let s = 0;
  for (const [itemSeq, q] of screenByItem) {
    const dis = num(disusedByItem.get(itemSeq));
    if (dis <= 0) continue;
    const phys = num(physByItem.get(itemSeq));
    s += Math.min(num(q), phys) - Math.min(num(q), phys - dis);
  }
  return s;
}

/** 기종 접두 파싱 시 제외할 부품명 토큰(부품명이 기종 자리에 온 경우 방어). */
const PART_TOKENS = new Set([
  'PISTON', 'CYLINDER', 'BACK HEAD', 'FRONT HEAD', 'F/HEAD', 'F/H', 'B/HEAD', 'B/H', 'BACK', 'FRONT',
]);

/**
 * 품명에서 4부품 별칭 분류. 한/영 혼용. 실측 '기타' 0건이나 방어용 유지.
 * @param {string} name 품명
 * @returns {'실린더'|'피스톤'|'프론트헤드'|'백헤드'|'기타'}
 */
export function classifyPart(name) {
  const raw = name || '';
  const s = raw.toUpperCase();
  if (raw.includes('실린더') || s.includes('CYLINDER')) return '실린더';
  if (raw.includes('피스톤') || s.includes('PISTON')) return '피스톤';
  if (s.includes('FRONT') || s.includes('F/HEAD') || s.includes('F/H') || raw.includes('프론트')) return '프론트헤드';
  if (s.includes('BACK') || s.includes('B/HEAD') || s.includes('B/H') || raw.includes('백헤드')) return '백헤드';
  return '기타';
}

/**
 * 258 최종부품 품번 접두를 기종키로 추출 (폴백). 예: 'AB034-0099D' -> 'AB034', 'B060-1001C' -> 'B060'.
 * XP-AB 가상 반제품 품번은 대상 아님(null).
 * @param {string} itemNo 품번
 * @returns {string|null}
 */
export function resolveModelFromItemNo(itemNo) {
  const s = (itemNo || '').trim();
  if (!s || s.toUpperCase().startsWith('XP-AB')) return null;
  const m = s.match(/^[A-Za-z]*\d+/);
  return m ? m[0].toUpperCase() : null;
}

/**
 * 완성품번(연삭품번) 끝자리 리비전 문자 추출. '-NNNN' 뒤 영문 접미 = 리비전.
 * 예: 'B032-1001J'→'J', 'AB062-0131A'→'A', 'B032-1001'→''(리비전 없음),
 *     'B056-1003_C00'→''(밑줄 리비전은 접기 대상 아님).
 * @param {string} itemNo 품번
 * @returns {string} 리비전 문자열(없으면 '')
 */
export function revisionOf(itemNo) {
  const s = (itemNo || '').trim().toUpperCase();
  const m = s.match(/(-\d+)([A-Z]+)$/);
  return m ? m[2] : '';
}

/**
 * 완성품번 리비전 접미 정규화 → base 완성품번. (리비전 교차 fungibility 판단/폴백용, 표시엔 미사용.)
 * @param {string} wanNo 완성품번
 * @returns {string|null}
 */
export function baseWanNo(wanNo) {
  const s = (wanNo || '').trim().toUpperCase();
  if (!s) return null;
  return s.replace(/(-\d+)[A-Z]+$/, '$1');
}

/**
 * 같은 base의 실제 리비전 품번들 중 최신(맨끝) 리비전 1개를 결정적으로 선택.
 * (리비전 미분리 폴백 경로에서만 사용; 신규 매트릭스는 리비전 분리라 각 품번이 자기 행.)
 * @param {Array<{itemNo:string, itemName?:string}>} items
 * @returns {{itemNo:string, itemName:string}|null}
 */
export function pickLatestRevisionItem(items) {
  if (!items || items.length === 0) return null;
  let best = null;
  let bestKey = null;
  for (const it of items) {
    const no = (it.itemNo || '').trim();
    if (!no) continue;
    const key = revisionOf(no) + ' ' + no.toUpperCase();
    if (bestKey === null || key > bestKey) {
      bestKey = key;
      best = { itemNo: no, itemName: (it.itemName || '').trim() };
    }
  }
  return best;
}

/**
 * 256 가공 품명 접두에서 기종명 추출('{기종}_{부품}가공'). '_' 앞 토큰이 부품명이면 제외.
 * (기종 마스터(_TDAItemClass) 없을 때 폴백.)
 * @param {string} itemName 256 가공 품명
 * @returns {string|null}
 */
export function planModelFromName(itemName) {
  const name = itemName || '';
  const us = name.indexOf('_');
  if (us <= 0) return null;
  const tok = name.slice(0, us).trim();
  if (!tok || PART_TOKENS.has(tok.toUpperCase())) return null;
  return tok;
}

// ── 기종 해석: 완성품(제품) 품번 → 기종 코드 (파워셀/폴백 크로스체크용) ─────────────
/** 완성품 품번의 도면/사양(설정) 세그먼트(숫자 없는 순수형). */
const KIJONG_PURE_DRAW = new Set([
  'BA', 'NA', 'NS', 'SS', 'SL', 'SLA', 'SLB', 'TA', 'NL', 'SA',
  'VNA', 'VNL', 'VSA', 'VBA', 'VSL', 'VSLB', 'ENA', 'ENS', 'ESS', 'NLB', 'NAB', 'SSB', 'HA',
]);
/** 도면/사양(설정) 세그먼트(숫자 포함형). */
const KIJONG_DIGIT_DRAW = /^(?:3P)?[A-Z]{1,3}\d+[A-Z]?$/;

/**
 * 완성 브레이커 제품 품번 → 기종 코드. 도면/사양 접미를 제거한 모델 지시자.
 * @param {string} prodItemNo 완성품(AssetSeq=2) 품번
 * @returns {string|null}
 */
export function kijongFromItemNo(prodItemNo) {
  const s = (prodItemNo || '').trim();
  if (!s) return null;
  let su = s.toUpperCase().split('(')[0];
  su = su.split('.')[0].replace(/_+$/, '').trim();
  const parts = su.split('-');
  while (parts.length > 1) {
    const last = parts[parts.length - 1];
    if (KIJONG_PURE_DRAW.has(last) || KIJONG_DIGIT_DRAW.test(last)) parts.pop();
    else break;
  }
  const out = parts.join('-').trim();
  return out || null;
}

/**
 * 대표 파워셀(POWER CELL) 선택 규칙. 한 연삭 최종부품이 여러 파워셀에 INPUT되면 대표 1개 =
 * 파워셀 품번 사전순 최소(lexicographic-min). 결정적.
 * @param {Array<{pcNo:string, kijong:string|null}>} candidates
 * @returns {{pcNo:string, kijong:string|null}|null}
 */
export function pickRepresentativePowerCell(candidates) {
  if (!candidates || candidates.length === 0) return null;
  let best = null;
  for (const c of candidates) {
    const no = (c.pcNo || '').trim();
    if (!no) continue;
    if (best === null || no < best.pcNo) best = { pcNo: no, kijong: c.kijong || null };
  }
  return best;
}

/** decimal/문자 → number 안전 변환. */
function num(v) {
  if (v == null) return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/** 음수 방지 floor. */
const floor0 = (v) => (v > 0 ? v : 0);

// ── SQL 상수 (verified, .206 2026-07-01) ───────────────────────────────────

// 생산계획 체인 진행대기 소스 (**핵심**): per (연삭품번 root, PlanNo, 공정, 취소여부) 지시/입고.
//   roots = 생산계획 root(SMSource=6054001, AssetSeq=4 = 연삭 최종부품 = 연삭품번).
//     [2026-07-02 C3] EXISTS(SemiPlan) 필터 제거 — 자식없는 root 436플랜(부분공정 롯트, 예: XP-AB-00000996)도 포함.
//   256/257/266 WO = ① SemiPlan 자식 계획에서 조인 + ③ 자식없는 root의 직결 WO(266 번들 153건 전부 여기).
//     ③은 NOT EXISTS(SemiPlan)로 한정 — 자식보유 root의 256/257은 자식에만 있음(감사 검증)이라 이중집계 없음.
//   258 WO = ② root 계획 자체에서 직접 조인(1회 — fan-out 방지).
//     ⚠ root는 SemiPlan 자식 2~510개 보유 가능 → fam 경유로 258을 조인하면 자식 수만큼 중복(검증됨).
//   [2026-07-02 M1] IsCancel 필터 제거 — 취소지시 하의 실물 입고도 집계 대상. IsCancel은 SELECT 컬럼으로
//     내려서 앱단에서 지시수량(OrderQty)만 비취소분 합산. (WorkReport/GoodIn엔 취소 컬럼 자체가 없음.)
//   입고(GoodIn) = SUM(_TPDSFCGoodIn.ProdQty) via _TPDSFCWorkReport, WO 단위.
//   [2026-07-02 PERF] gin에 WHERE G.CompanySeq=@CompanySeq 푸시다운 — LEFT JOIN 조건이 이미
//     gin.CompanySeq=@CompanySeq 를 요구하므로 결과 동일(타사 그룹은 조인 불가), 전사 GROUP BY 스캔만 제거.
//   clsKijong = root(연삭품번)의 _TDAItemClass.UMItemClass → _TDAUMinor.MinorName (마스터 기종, 100% 커버).
//   반환 = (wanSeq, wanNo=연삭품번 리비전, wanName=OWN 품명, clsKijong, ProdPlanNo, ProcSeq, IsCancel, OrderQty, GoodIn).
//   [2026-07-02 STAGE B] procItemNo/procItemName = 그 공정 산출품목(WO GoodItemSeq)의 품번/품명
//     (가공=XP-AB 가공품, 열처리=열처리품, 연삭=연삭품번 자신) — 드릴다운 공정품번 표시용.
//   compat-100 안전: 비재귀 CTE, LEFT JOIN, 파라미터 바인딩(@CompanySeq)만. SELECT-only.
const SQL_PLAN_PROC = `
;WITH roots AS (
  SELECT P.CompanySeq, P.ProdPlanSeq AS rootSeq, P.ProdPlanNo,
         P.ItemSeq AS wanSeq, RI.ItemNo AS wanNo, RI.ItemName AS wanName,
         LTRIM(RTRIM(UM.MinorName)) AS clsKijong
  FROM _TPDMPSDailyProdPlan P WITH(NOLOCK)
  JOIN _TDAItem RI WITH(NOLOCK) ON RI.CompanySeq=P.CompanySeq AND RI.ItemSeq=P.ItemSeq AND RI.AssetSeq=4
  LEFT JOIN _TDAItemClass IC WITH(NOLOCK) ON IC.CompanySeq=P.CompanySeq AND IC.ItemSeq=P.ItemSeq
  LEFT JOIN _TDAUMinor UM WITH(NOLOCK) ON UM.CompanySeq=P.CompanySeq AND UM.MinorSeq=IC.UMItemClass
  WHERE P.CompanySeq=@CompanySeq AND P.SMSource=6054001
),
wo AS (
  SELECT r.wanSeq, r.wanNo, r.wanName, r.clsKijong, r.ProdPlanNo, WO.ProcSeq,
         WO.WorkOrderSeq, WO.WorkOrderSerl, WO.OrderQty, WO.WorkDate, WO.GoodItemSeq, WO.WorkCenterSeq, WO.FactUnit,
         ISNULL(WO.IsCancel,'0') AS IsCancel
  FROM roots r
  JOIN _TPDDailyProdPlanSemiPlan L WITH(NOLOCK) ON L.CompanySeq=r.CompanySeq AND L.ProdPlanSeq=r.rootSeq
  JOIN _TPDSFCWorkOrder WO WITH(NOLOCK) ON WO.CompanySeq=r.CompanySeq AND WO.ProdPlanSeq=L.SemiProdPlanSeq
       AND WO.FactUnit=4 AND WO.ProcSeq IN (256,257,266)
  UNION ALL
  SELECT r.wanSeq, r.wanNo, r.wanName, r.clsKijong, r.ProdPlanNo, WO.ProcSeq,
         WO.WorkOrderSeq, WO.WorkOrderSerl, WO.OrderQty, WO.WorkDate, WO.GoodItemSeq, WO.WorkCenterSeq, WO.FactUnit,
         ISNULL(WO.IsCancel,'0') AS IsCancel
  FROM roots r
  JOIN _TPDSFCWorkOrder WO WITH(NOLOCK) ON WO.CompanySeq=r.CompanySeq AND WO.ProdPlanSeq=r.rootSeq
       AND WO.FactUnit=4 AND WO.ProcSeq=258
  UNION ALL
  SELECT r.wanSeq, r.wanNo, r.wanName, r.clsKijong, r.ProdPlanNo, WO.ProcSeq,
         WO.WorkOrderSeq, WO.WorkOrderSerl, WO.OrderQty, WO.WorkDate, WO.GoodItemSeq, WO.WorkCenterSeq, WO.FactUnit,
         ISNULL(WO.IsCancel,'0') AS IsCancel
  FROM roots r
  JOIN _TPDSFCWorkOrder WO WITH(NOLOCK) ON WO.CompanySeq=r.CompanySeq AND WO.ProdPlanSeq=r.rootSeq
       AND WO.FactUnit=4 AND WO.ProcSeq IN (256,257,266)
  WHERE NOT EXISTS (SELECT 1 FROM _TPDDailyProdPlanSemiPlan L2 WITH(NOLOCK)
                    WHERE L2.CompanySeq=r.CompanySeq AND L2.ProdPlanSeq=r.rootSeq)
),
gin AS (
  SELECT R.CompanySeq, R.WorkOrderSeq, R.WorkOrderSerl, SUM(G.ProdQty) AS gq
  FROM _TPDSFCGoodIn G WITH(NOLOCK)
  JOIN _TPDSFCWorkReport R WITH(NOLOCK) ON R.CompanySeq=G.CompanySeq AND R.WorkReportSeq=G.WorkReportSeq
  WHERE G.CompanySeq=@CompanySeq
  GROUP BY R.CompanySeq, R.WorkOrderSeq, R.WorkOrderSerl
)
SELECT wo.wanSeq, wo.wanNo, wo.wanName, wo.clsKijong, wo.ProdPlanNo, wo.ProcSeq, wo.IsCancel,
       wo.GoodItemSeq, wo.WorkCenterSeq, wo.FactUnit,
       GI.ItemNo AS procItemNo, GI.ItemName AS procItemName,
       MIN(wo.WorkDate) AS WorkDate,
       MAX(wo.WorkDate) AS MaxWorkDate,
       SUM(wo.OrderQty) AS OrderQty, SUM(ISNULL(gin.gq,0)) AS GoodIn
FROM wo
LEFT JOIN gin ON gin.CompanySeq=@CompanySeq AND gin.WorkOrderSeq=wo.WorkOrderSeq AND gin.WorkOrderSerl=wo.WorkOrderSerl
LEFT JOIN _TDAItem GI WITH(NOLOCK) ON GI.CompanySeq=@CompanySeq AND GI.ItemSeq=wo.GoodItemSeq
GROUP BY wo.wanSeq, wo.wanNo, wo.wanName, wo.clsKijong, wo.ProdPlanNo, wo.ProcSeq, wo.IsCancel,
         wo.GoodItemSeq, wo.WorkCenterSeq, wo.FactUnit, GI.ItemNo, GI.ItemName`;

// [2026-07-02 C3] 연삭품번 유니버스: 258(연삭) FU4 비취소 WO 이력이 있는 전 품목 (감사 기준 961종).
//   활동(대기/재고) 0이어도 화면 행으로 표현 가능해야 함 — allWan 소스.
//   기종은 품목 자신의 마스터(_TDAItemClass→_TDAUMinor).
const SQL_WAN_UNIVERSE = `
SELECT DISTINCT WO.GoodItemSeq AS wanSeq, I.ItemNo AS wanNo, I.ItemName AS wanName,
       LTRIM(RTRIM(UM.MinorName)) AS clsKijong
FROM _TPDSFCWorkOrder WO WITH(NOLOCK)
JOIN _TDAItem I WITH(NOLOCK) ON I.CompanySeq=WO.CompanySeq AND I.ItemSeq=WO.GoodItemSeq
LEFT JOIN _TDAItemClass IC WITH(NOLOCK) ON IC.CompanySeq=I.CompanySeq AND IC.ItemSeq=I.ItemSeq
LEFT JOIN _TDAUMinor UM WITH(NOLOCK) ON UM.CompanySeq=IC.CompanySeq AND UM.MinorSeq=IC.UMItemClass
WHERE WO.CompanySeq=@CompanySeq AND WO.FactUnit=4 AND WO.ProcSeq=258
  AND ISNULL(WO.IsCancel,'0')<>'1'`;

// 워크센터 → 외주처(CustSeq, CustName). 진행대기 공정의 외주처 라벨/단가 매칭용.
const SQL_WORKCENTER = `
SELECT WC.WorkCenterSeq, LTRIM(RTRIM(WC.WorkCenterName)) AS WorkCenterName,
       WC.CustSeq, LTRIM(RTRIM(OC.CustName)) AS CustName
FROM _TPDBaseWorkCenter WC WITH(NOLOCK)
LEFT JOIN _TDACust OC WITH(NOLOCK) ON OC.CompanySeq=WC.CompanySeq AND OC.CustSeq=WC.CustSeq
WHERE WC.CompanySeq=@CompanySeq AND WC.FactUnit=4`;

// 외주단가(전 유효기간): (CustSeq, ItemSeq, ProcSeq, Price, StartDate, EndDate). WorkDate로 행별 매칭.
const SQL_OSP_PRICE_ALL = `
SELECT PI.CustSeq, PI.ItemSeq, PI.ProcSeq, PI.Price, PI.StartDate, PI.EndDate
FROM _TPDOSPPriceItem PI WITH(NOLOCK)
WHERE PI.CompanySeq=@CompanySeq
  AND PI.Price IS NOT NULL
  AND ISNULL(PI.IsStop, '') <> '1'`;

// 파워셀 맵: 연삭 최종부품(연삭품번 ItemSeq=SubItemSeq)을 소비하는 파워셀 부모(ItemName LIKE '%POWER CELL%').
//   시드 = 258 WO 산출품(FactUnit=4). 대표 = 앱단 pickRepresentativePowerCell(품번 사전순 최소).
//   기종 = 파워셀 부모의 _TDAItemClass.UMItemClass → _TDAUMinor.MinorName.
const SQL_POWERCELL = `
SELECT B.SubItemSeq AS finalSeq, P.ItemNo AS pcNo, LTRIM(RTRIM(UM.MinorName)) AS pcKijong
FROM _TPDBOM B WITH(NOLOCK)
JOIN _TDAItem P WITH(NOLOCK) ON P.CompanySeq=B.CompanySeq AND P.ItemSeq=B.ItemSeq
LEFT JOIN _TDAItemClass IC WITH(NOLOCK) ON IC.CompanySeq=P.CompanySeq AND IC.ItemSeq=P.ItemSeq
LEFT JOIN _TDAUMinor UM WITH(NOLOCK) ON UM.CompanySeq=P.CompanySeq AND UM.MinorSeq=IC.UMItemClass
WHERE B.CompanySeq=@CompanySeq
  AND P.ItemName LIKE '%POWER CELL%'
  AND B.SubItemSeq IN (
    SELECT DISTINCT WO.GoodItemSeq
    FROM _TPDSFCWorkOrder WO WITH(NOLOCK)
    WHERE WO.CompanySeq=@CompanySeq AND WO.FactUnit=4 AND WO.ProcSeq=258 AND ISNULL(WO.IsCancel,'0')<>'1'
  )`;

// 완성재고 = ATT 제품자재창고(WH3) 표준 실재고 ∩ 258(연삭) 최종부품. (기존 유지, 창고 실재고 소스.)
//   실재고 = 이월(월마감 min StkYM _TLGWHStock) + Σ(InOut*Qty over _TLGInOutStock⋈_TLGInOutDaily 확정분).
//   품목별 음수 floor(net.q>0), 모집단 _TDAItemAsset.IsQty<>'1'. WH3 전체 중 258 산출품만 교집합.
//   [2026-07-02 PERF] g258 을 CTE 선두로 올려 prev/mov 집계를 258 산출품으로 선제 한정.
//     동일성 증명: 최종 결과는 net⋈g258 내부조인이고 prev/mov 집계는 ItemSeq별(품목간 혼합 없음)이라
//     비-g258 품목 행 제거는 최종 조인에서 어차피 탈락할 행만 제거 — 결과 비트동일(실측 195행 IDENTICAL,
//     3.7s→1.0s). WH3 이동이력 2.6M행 전량 집계가 원인이었음.
const SQL_COMPLETED = `
;WITH whs AS (
  SELECT WHSeq FROM (VALUES (${ATT_PRODUCT_WHSEQ}),${ATT_DISUSED_WHSEQS.map((w) => `(${w})`).join(',')}) v(WHSeq)
),
fy AS (  -- 창고별 이월 시작 월 (없으면 mov 쪽 ISNULL 폴백 '190001')
  SELECT A.WHSeq, MIN(A.StkYM) AS FromYM
  FROM _TLGWHStock A WITH(NOLOCK)
  JOIN whs ON whs.WHSeq = A.WHSeq
  WHERE A.CompanySeq = @CompanySeq
  GROUP BY A.WHSeq
),
g258 AS (
  SELECT DISTINCT WO.GoodItemSeq
  FROM _TPDSFCWorkOrder WO WITH(NOLOCK)
  WHERE WO.CompanySeq = @CompanySeq AND WO.FactUnit = 4 AND WO.ProcSeq = 258 AND ISNULL(WO.IsCancel,'0') <> '1'
),
prev AS (
  SELECT A.WHSeq, A.ItemSeq, SUM(A.PrevQty) AS pq
  FROM _TLGWHStock A WITH(NOLOCK)
  JOIN g258 ON g258.GoodItemSeq = A.ItemSeq
  JOIN fy ON fy.WHSeq = A.WHSeq AND A.StkYM = fy.FromYM
  WHERE A.CompanySeq = @CompanySeq
  GROUP BY A.WHSeq, A.ItemSeq
),
mov AS (
  SELECT A.WHSeq, A.ItemSeq, SUM(A.InOut * A.Qty) AS mq
  FROM _TLGInOutStock A WITH(NOLOCK)
  JOIN whs ON whs.WHSeq = A.WHSeq
  JOIN g258 ON g258.GoodItemSeq = A.ItemSeq
  JOIN _TLGInOutDaily C WITH(NOLOCK)
       ON C.CompanySeq = A.CompanySeq AND A.InOutType = C.InOutType AND A.InOutSeq = C.InOutSeq
  WHERE A.CompanySeq = @CompanySeq
    AND A.InOutDate BETWEEN ISNULL((SELECT f.FromYM FROM fy f WHERE f.WHSeq = A.WHSeq),'190001') + '01' AND @AsOf
  GROUP BY A.WHSeq, A.ItemSeq
),
net AS (  -- floor 는 (창고, 품목) 단위 — 창고재고조회와 동일 의미론
  SELECT ISNULL(p.WHSeq, m.WHSeq) AS WHSeq,
         ISNULL(p.ItemSeq, m.ItemSeq) AS ItemSeq,
         ISNULL(p.pq,0) + ISNULL(m.mq,0) AS q
  FROM prev p FULL OUTER JOIN mov m ON p.ItemSeq = m.ItemSeq AND p.WHSeq = m.WHSeq
)
SELECT net.WHSeq, LTRIM(RTRIM(W.WHName)) AS WHName, net.ItemSeq, B.ItemNo, B.ItemName, B.Spec,
       LTRIM(RTRIM(UM.MinorName)) AS clsKijong,
       ( SELECT MIN(P2.ProdPlanNo)
           FROM _TPDSFCWorkOrder WO2 WITH(NOLOCK)
           JOIN _TPDMPSDailyProdPlan P2 WITH(NOLOCK)
                ON P2.CompanySeq = WO2.CompanySeq AND P2.ProdPlanSeq = WO2.ProdPlanSeq
          WHERE WO2.CompanySeq = @CompanySeq AND WO2.GoodItemSeq = net.ItemSeq
            AND WO2.ProcSeq IN (256,257,258,266) AND ISNULL(WO2.IsCancel,'0') <> '1' ) AS ProdPlanNo,
       net.q AS completed
FROM net
JOIN g258 ON g258.GoodItemSeq = net.ItemSeq
JOIN _TDAWH W WITH(NOLOCK) ON W.CompanySeq = @CompanySeq AND W.WHSeq = net.WHSeq
JOIN _TDAItem B WITH(NOLOCK) ON B.CompanySeq = @CompanySeq AND B.ItemSeq = net.ItemSeq
JOIN _TDAItemAsset I WITH(NOLOCK) ON I.CompanySeq = @CompanySeq AND I.AssetSeq = B.AssetSeq AND I.IsQty <> '1'
LEFT JOIN _TDAItemClass IC WITH(NOLOCK) ON IC.CompanySeq = @CompanySeq AND IC.ItemSeq = net.ItemSeq
LEFT JOIN _TDAUMinor UM WITH(NOLOCK) ON UM.CompanySeq = @CompanySeq AND UM.MinorSeq = IC.UMItemClass
WHERE net.q > 0`;

/** [2026-07-03] 외주 불용창고(미성 2299/신진 2300)의 재공(가공·열처리·266 산출품) 실물 —
 *  대기 컬럼(plan-flow)과 이중계상 금지, 정보성 리포트로만 노출. */
const SQL_DISUSED_WIP = `
;WITH whs AS ( SELECT WHSeq FROM (VALUES (2299),(2300)) v(WHSeq) ),
stg AS (
  SELECT DISTINCT WO.GoodItemSeq
  FROM _TPDSFCWorkOrder WO WITH(NOLOCK)
  WHERE WO.CompanySeq = @CompanySeq AND WO.FactUnit = 4 AND WO.ProcSeq IN (256,257,266)
)
SELECT x.WHSeq, LTRIM(RTRIM(W.WHName)) AS WHName, SUM(x.q) AS qty, COUNT(*) AS items
FROM (
  SELECT A.WHSeq, A.ItemSeq, SUM(A.InOut * A.Qty) AS q
  FROM _TLGInOutStock A WITH(NOLOCK)
  JOIN whs ON whs.WHSeq = A.WHSeq
  JOIN stg ON stg.GoodItemSeq = A.ItemSeq
  WHERE A.CompanySeq = @CompanySeq
  GROUP BY A.WHSeq, A.ItemSeq
  HAVING SUM(A.InOut * A.Qty) > 0
) x
JOIN _TDAWH W WITH(NOLOCK) ON W.CompanySeq = @CompanySeq AND W.WHSeq = x.WHSeq
GROUP BY x.WHSeq, W.WHName`;

/**
 * [2026-07-03 창고실물 대조] 공정별 대기 실물이 앉아있는 외주 창고 세트 (.tmp/wh/MISUNG_BRIDGE.md 검증).
 * 열처리(257) 대기 실물 = 가공(256/266) 산출품 → 미성 창고: 214(미성외주) + 2299(미성외주_불용).
 * 연삭(258) 대기 실물 = 열처리(257) 산출품 → 신진/지큐 창고: 219(신진외주) + 2497(지큐) + 2300(신진외주_불용).
 * 가공(256) 대기 실물(소재)은 추적 대상 아님 — 창고 매핑 없음.
 */
export const STAGE_WH = {
  257: [214, 2299],
  258: [219, 2497, 2300],
};

/**
 * [2026-07-03 창고실물 대조] 공정별 외주창고 표준 실재고 — per (Stage, WHSeq, ItemSeq).
 * 실재고 공식 = SQL_COMPLETED 와 동일(창고재고조회 SP와 품목별 0 diff 검증, MISUNG_BRIDGE §0):
 *   이월(월마감 min StkYM _TLGWHStock PrevQty) + Σ(InOut*Qty, _TLGInOutStock⋈_TLGInOutDaily 확정분),
 *   (창고, 품목) 단위 floor(q>0), 모집단 _TDAItemAsset.IsQty<>'1'.
 * 슬리밍: 품목을 그 스테이지 산출품으로 선제 한정 (SQL_COMPLETED g258 선필터와 동일 기법 — 결과 동일):
 *   Stage 257 창고(미성 계열) = 256/266 WO 산출품, Stage 258 창고(신진/지큐 계열) = 257 WO 산출품.
 * compat-100 안전: 비재귀 CTE, VALUES 생성자, FULL OUTER JOIN, 파라미터 바인딩만. SELECT-only.
 */
const SQL_STAGE_WH_STOCK = `
;WITH whs AS (
  SELECT WHSeq, Stage FROM (VALUES ${Object.entries(STAGE_WH)
    .map(([stage, ws]) => ws.map((w) => `(${w},${stage})`).join(','))
    .join(',')}) v(WHSeq, Stage)
),
stg AS (
  SELECT DISTINCT 257 AS Stage, WO.GoodItemSeq
  FROM _TPDSFCWorkOrder WO WITH(NOLOCK)
  WHERE WO.CompanySeq=@CompanySeq AND WO.FactUnit=4 AND WO.ProcSeq IN (256,266)
  UNION
  SELECT DISTINCT 258 AS Stage, WO.GoodItemSeq
  FROM _TPDSFCWorkOrder WO WITH(NOLOCK)
  WHERE WO.CompanySeq=@CompanySeq AND WO.FactUnit=4 AND WO.ProcSeq=257
),
fy AS (
  SELECT A.WHSeq, MIN(A.StkYM) AS FromYM
  FROM _TLGWHStock A WITH(NOLOCK)
  JOIN whs ON whs.WHSeq = A.WHSeq
  WHERE A.CompanySeq = @CompanySeq
  GROUP BY A.WHSeq
),
prev AS (
  SELECT A.WHSeq, A.ItemSeq, SUM(A.PrevQty) AS pq
  FROM _TLGWHStock A WITH(NOLOCK)
  JOIN whs ON whs.WHSeq = A.WHSeq
  JOIN stg ON stg.Stage = whs.Stage AND stg.GoodItemSeq = A.ItemSeq
  JOIN fy ON fy.WHSeq = A.WHSeq AND A.StkYM = fy.FromYM
  WHERE A.CompanySeq = @CompanySeq
  GROUP BY A.WHSeq, A.ItemSeq
),
mov AS (
  SELECT A.WHSeq, A.ItemSeq, SUM(A.InOut * A.Qty) AS mq
  FROM _TLGInOutStock A WITH(NOLOCK)
  JOIN whs ON whs.WHSeq = A.WHSeq
  JOIN stg ON stg.Stage = whs.Stage AND stg.GoodItemSeq = A.ItemSeq
  JOIN _TLGInOutDaily C WITH(NOLOCK)
       ON C.CompanySeq = A.CompanySeq AND A.InOutType = C.InOutType AND A.InOutSeq = C.InOutSeq
  WHERE A.CompanySeq = @CompanySeq
    AND A.InOutDate BETWEEN ISNULL((SELECT f.FromYM FROM fy f WHERE f.WHSeq = A.WHSeq),'190001') + '01' AND @AsOf
  GROUP BY A.WHSeq, A.ItemSeq
),
net AS (  -- floor 는 (창고, 품목) 단위 — 창고재고조회와 동일 의미론
  SELECT ISNULL(p.WHSeq, m.WHSeq) AS WHSeq,
         ISNULL(p.ItemSeq, m.ItemSeq) AS ItemSeq,
         ISNULL(p.pq,0) + ISNULL(m.mq,0) AS q
  FROM prev p FULL OUTER JOIN mov m ON p.ItemSeq = m.ItemSeq AND p.WHSeq = m.WHSeq
)
SELECT whs.Stage, net.WHSeq, LTRIM(RTRIM(W.WHName)) AS WHName, net.ItemSeq, net.q AS qty
FROM net
JOIN whs ON whs.WHSeq = net.WHSeq
JOIN _TDAWH W WITH(NOLOCK) ON W.CompanySeq = @CompanySeq AND W.WHSeq = net.WHSeq
JOIN _TDAItem B WITH(NOLOCK) ON B.CompanySeq = @CompanySeq AND B.ItemSeq = net.ItemSeq
JOIN _TDAItemAsset I WITH(NOLOCK) ON I.CompanySeq = @CompanySeq AND I.AssetSeq = B.AssetSeq AND I.IsQty <> '1'
WHERE net.q > 0`;

/**
 * [RC8b] 하류완결 증거 이벤트 — 연삭품번(생산계획 root, AssetSeq=4) 유니버스에 대해
 *   E1: 완성창고(WH3 + ATT 불용 5개) '입고'(InOut=1, 확정 Daily 조인) per (품목, 일자)
 *   E2: 파워셀 조립 소비(_TPDSFCMatinput) per (품목, 일자)
 * (품목,일자[,유형]) 그룹 순양수만 반환(HAVING>0) — y2_events.py 증거팩과 동일 의미론.
 * lot 별 '최종활동일 이후' 합산은 앱단(sumEventsAfter). compat-100 안전: 비재귀 CTE,
 * UNION ALL, 파라미터 바인딩만. SELECT-only.
 */
const SQL_DOWNSTREAM_EVIDENCE = `
;WITH wan AS (
  SELECT DISTINCT P.ItemSeq
  FROM _TPDMPSDailyProdPlan P WITH(NOLOCK)
  JOIN _TDAItem RI WITH(NOLOCK) ON RI.CompanySeq=P.CompanySeq AND RI.ItemSeq=P.ItemSeq AND RI.AssetSeq=4
  WHERE P.CompanySeq=@CompanySeq AND P.SMSource=6054001
)
SELECT 1 AS kind, x.ItemSeq, x.d, x.q FROM (
  SELECT A.ItemSeq, LTRIM(RTRIM(A.InOutDate)) AS d, SUM(A.Qty) AS q
  FROM _TLGInOutStock A WITH(NOLOCK)
  JOIN wan ON wan.ItemSeq = A.ItemSeq
  JOIN _TLGInOutDaily C WITH(NOLOCK)
       ON C.CompanySeq = A.CompanySeq AND A.InOutType = C.InOutType AND A.InOutSeq = C.InOutSeq
  WHERE A.CompanySeq=@CompanySeq AND A.InOut = 1 AND A.InOutDate <= @AsOf
    AND A.WHSeq IN (${[ATT_PRODUCT_WHSEQ, ...ATT_DISUSED_WHSEQS].join(',')})
  GROUP BY A.ItemSeq, A.InOutDate, A.InOutType
  HAVING SUM(A.Qty) > 0
) x
UNION ALL
SELECT 2 AS kind, y.MatItemSeq, y.d, y.q FROM (
  SELECT M.MatItemSeq, LTRIM(RTRIM(M.InputDate)) AS d, SUM(M.Qty) AS q
  FROM _TPDSFCMatinput M WITH(NOLOCK)
  JOIN wan ON wan.ItemSeq = M.MatItemSeq
  WHERE M.CompanySeq=@CompanySeq
  GROUP BY M.MatItemSeq, M.InputDate
  HAVING SUM(M.Qty) > 0
) y`;

/** YYYYMMDD(오늘) — ASOF 기준일. */
function asOfToday() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

// ── [2026-07-02 PERF] 서버 캐시 (module-scope, per Node process) ────────────
// TTL 정책:
//   TTL_MASTER_MS (10분) — 마스터성 소스: 외주단가 / 워크센터 / 파워셀 BOM / 연삭품번 유니버스.
//     변동이 드문 기준정보. TTL 만료로만 무효화(명시 invalidation 없음 — 의도).
//   TTL_LIVE_MS (20초) — 라이브 소스: 생산계획 체인 rows / WH3 완성재고.
//     화면 30초 폴링·API 매트릭스 캐시(25초)보다 짧게 유지 → 폴링 주기마다 실 DB 재조회.
//     트레이스(queryTrace)도 같은 캐시를 공유하므로 드릴다운 Σ == 표시 중인 셀 (동일 스냅샷).
// 동시요청은 in-flight Promise 공유(dedup) — 같은 소스 이중 조회 방지.
// ⚠ 캐시 값(Map/배열)은 소비측에서 절대 변형(mutate) 금지 — queryMatrix/queryTrace는 읽기만 한다.
const TTL_MASTER_MS = 10 * 60 * 1000;
const TTL_LIVE_MS = 20 * 1000;
const _srvCache = new Map(); // key → {at, value}
const _srvInflight = new Map(); // key → Promise

/**
 * TTL 캐시 + in-flight dedup. noCache=true 시 캐시 읽기를 건너뛰고 실 조회(값은 캐시에 갱신 저장).
 * @param {string} key
 * @param {number} ttlMs
 * @param {() => Promise<any>} fetcher
 * @param {boolean} [noCache]
 */
async function cachedFetch(key, ttlMs, fetcher, noCache = false) {
  if (!noCache) {
    const e = _srvCache.get(key);
    if (e && Date.now() - e.at <= ttlMs) return e.value;
    const inflight = _srvInflight.get(key);
    if (inflight) return inflight;
  }
  const promise = (async () => {
    const value = await fetcher();
    _srvCache.set(key, { at: Date.now(), value });
    return value;
  })();
  if (!noCache) _srvInflight.set(key, promise);
  try {
    return await promise;
  } finally {
    if (_srvInflight.get(key) === promise) _srvInflight.delete(key);
  }
}

/**
 * SQL_PLAN_PROC 원천 행 → per (연삭품번 리비전, PlanNo) 집계. (순수 함수 — 단위 테스트 대상.)
 * [M1] 입고(GoodIn)는 취소 여부와 무관하게 합산(물리적 사실). 지시(OrderQty)는 비취소 행만 합산.
 * [R1 2026-07-03] 266(가공+열처리 번들) 행: 지시/대표는 폴드로 256 귀속(현행 유지),
 *   입고는 stats.g266 에 별도 누적 → computePending 이 열처리(257) 크레딧으로 가산.
 * [R2/R3 2026-07-03] fossil 분류 입력(stats): recv/recvCancelled = 256+266 입고(취소분 구분),
 *   has257WO/has258WO = 실제 257/258 WO 행 존재(취소 포함), lastTouch = 전 행 MAX(WorkDate)
 *   (SQL MaxWorkDate 컬럼 — 없으면 WorkDate 폴백, 그룹 MIN이라 과소평가 가능하므로 SQL이 정본).
 * [STAGE B / M8] 대표 행(단가·외주처·공정품번 매칭 입력) 선택은 결정적:
 *   비취소 행 우선, 그 안에서 (WorkDate 최소(공백은 최후), GoodItemSeq 최소, WorkCenterSeq 최소) 행 1개.
 *   비취소 행이 없으면 취소 행에 같은 규칙 적용. 대표는 실제 WO 1행의 일관 컨텍스트
 *   (workDate/goodItemSeq/workCenterSeq/procItemNo·Name이 같은 행에서 나옴 — 합성 컨텍스트 금지).
 * @param {Array<object>} recordset SQL_PLAN_PROC 결과 행 (IsCancel, procItemNo/Name 컬럼 포함)
 * @returns {{plans: Map<string, {wanSeq, wanNo, wanName, clsKijong, prodPlanNo, byProc: Map<number,{order,goodin,goodItemSeq,workCenterSeq,workDate,procItemNo,procItemName,hasActive}>}>}}
 *   key = wanSeq + '|' + prodPlanNo.
 */
export function buildPlansFromRows(recordset) {
  // 대표 행 정렬키: WorkDate(공백=최후) → GoodItemSeq → WorkCenterSeq. 행순서 무관 결정적 (M8).
  const repKeyOf = (row, wd) => {
    const gi = row.GoodItemSeq == null ? '999999999999' : String(Number(row.GoodItemSeq)).padStart(12, '0');
    const wc = row.WorkCenterSeq == null ? '999999999999' : String(Number(row.WorkCenterSeq)).padStart(12, '0');
    return (wd || '99999999') + '|' + gi + '|' + wc;
  };
  const applyRep = (bp, row, wd) => {
    bp.goodItemSeq = row.GoodItemSeq == null ? null : Number(row.GoodItemSeq);
    bp.workCenterSeq = row.WorkCenterSeq == null ? null : Number(row.WorkCenterSeq);
    bp.workDate = wd;
    bp.procItemNo = String(row.procItemNo || '').trim() || null;
    bp.procItemName = String(row.procItemName || '').trim() || null;
  };
  const plans = new Map();
  for (const row of recordset) {
    const rawProc = Number(row.ProcSeq);
    const proc = foldProc(rawProc);
    const cancelled = String(row.IsCancel == null ? '0' : row.IsCancel).trim() === '1';
    const wanSeq = Number(row.wanSeq);
    const prodPlanNo = row.ProdPlanNo;
    const key = wanSeq + '|' + prodPlanNo;
    let p = plans.get(key);
    if (!p) {
      p = {
        wanSeq,
        wanNo: (row.wanNo || '').trim(),
        wanName: (row.wanName || '').trim(),
        clsKijong: (row.clsKijong || '').trim() || null,
        prodPlanNo,
        byProc: new Map(),
        // [R1/R2/R3] fossil 분류 + 266 열처리 크레딧 입력 (classifyFossil / computePending 참조)
        stats: { g266: 0, recv: 0, recvCancelled: 0, has257WO: false, has258WO: false, lastTouch: '' },
      };
      plans.set(key, p);
    }
    // [R2/R3] lot-레벨 통계 (폴드 전 원 공정 기준)
    const maxWd = String(row.MaxWorkDate != null ? row.MaxWorkDate : row.WorkDate || '').trim();
    if (maxWd && maxWd > p.stats.lastTouch) p.stats.lastTouch = maxWd;
    const gq = num(row.GoodIn);
    if (rawProc === 266) {
      p.stats.g266 += gq; // [R1] 열처리(257) 크레딧 — computePending 에서 가산
      p.stats.recv += gq;
      if (cancelled) p.stats.recvCancelled += gq;
    } else if (rawProc === 256) {
      p.stats.recv += gq;
      if (cancelled) p.stats.recvCancelled += gq;
    } else if (rawProc === 257) {
      p.stats.has257WO = true;
    } else if (rawProc === 258) {
      p.stats.has258WO = true;
    }
    let bp = p.byProc.get(proc);
    if (!bp) {
      bp = {
        order: 0, goodin: 0, goodItemSeq: null, workCenterSeq: null, workDate: '',
        procItemNo: null, procItemName: null, hasActive: false, repKey: null,
      };
      p.byProc.set(proc, bp);
    }
    bp.goodin += num(row.GoodIn); // 입고는 물리적 사실 — 취소지시 하 입고도 집계 (M1)
    const wd = String(row.WorkDate || '').trim();
    const k = repKeyOf(row, wd);
    if (!cancelled) {
      bp.order += num(row.OrderQty); // 지시수량은 비취소분만
      if (!bp.hasActive || k < bp.repKey) {
        bp.hasActive = true; // 대표 전환: 취소행 폴백값을 비취소 행으로 교체
        bp.repKey = k;
        applyRep(bp, row, wd);
      }
    } else if (!bp.hasActive && (bp.repKey == null || k < bp.repKey)) {
      bp.repKey = k;
      applyRep(bp, row, wd);
    }
  }
  return { plans };
}

/**
 * 생산계획 체인 진행대기 원천 행 조회 + per (연삭품번 리비전, PlanNo)로 집계.
 * [PERF] TTL_LIVE_MS(20초) 캐시 — 매트릭스·트레이스가 동일 스냅샷 공유(셀==Σ드릴다운 일관성).
 * @returns {Promise<{plans: Map<string, object>}>} buildPlansFromRows 참조.
 */
function fetchPlanProcRows(pool, companySeq, noCache = false) {
  return cachedFetch(`plan|${companySeq}`, TTL_LIVE_MS, async () => {
    const r = await pool.request()
      .input('CompanySeq', sql.Int, companySeq)
      .query(SQL_PLAN_PROC);
    return buildPlansFromRows(r.recordset);
  }, noCache);
}

/**
 * per (연삭품번 리비전, PlanNo)에서 공정별 진행대기 산출.
 * [2026-07-03 R1] 266 번들 입고 = 열처리 크레딧: g257eff = 입고257 + stats.g266.
 *   266 번들("가공+열처리")의 입고는 열처리 통과의 물리적 기록 — 가공(폴드)과 열처리 양쪽 크레딧.
 *   지시는 폴드로 가공(256) 귀속 유지. 266-only lot 은 열처리대기 0, 연삭대기 = g266 − 입고258.
 * [2026-07-02 C1/C2] 하류증거 단조 보정 (red-team R-C, 창고 실물 대비 검증):
 *   연삭 입고는 가공·열처리 통과의 물리적 증거 → 유효입고 g257' = max(g257eff, g258), g256' = max(g256, g257').
 *   가공(256)   = 지시256 − g256'   (초과입고 시 음수 가능 → floor@0, flooredAfterCorrection으로 보고)
 *   열처리(257) = g256' − g257'     (구조적으로 ≥0)
 *   연삭(258)   = g257' − 입고258   (구조적으로 ≥0)
 * 스킵기록 롯트(예: 연삭입고만 존재)의 상류 유령 대기가 0이 된다.
 * in-flight 판정(참고 플래그 — [M2] 스코프 필터로는 더 이상 사용 안 함): 256/257/258 중 하나라도 order>goodin.
 * @param {{byProc: Map<number,{order:number,goodin:number}>, stats?:{g266:number}}} plan
 * @returns {{inflight:boolean, pending:{256,257,258}, raw:{256,257,258}, adjRaw:{256,257,258}, prevIn:{256,257,258}, thisIn:{256,257,258}}}
 *   pending = 단조보정+floor 후(≥0), raw = R1 크레딧 반영·보정 전 원시(음수 진단용, M7), adjRaw = 보정 후 floor 전.
 */
export function computePending(plan) {
  const g = (p) => plan.byProc.get(p) || { order: 0, goodin: 0 };
  const b256 = g(256), b257 = g(257), b258 = g(258);
  const g266 = plan.stats ? num(plan.stats.g266) : 0; // [R1] 266 번들 입고 (b256.goodin 에 폴드 기포함)
  const g257eff = b257.goodin + g266;                 // [R1] 열처리 유효입고 = 입고257 + 266 번들 입고
  const inflight =
    b256.order > b256.goodin + 1e-9 ||
    b257.order > g257eff + 1e-9 ||
    b258.order > b258.goodin + 1e-9;
  // 보정 전 원시 raw (진단·negativeReport 용 — 전량 보존, M7. R1 크레딧은 반영된 값)
  const raw256 = b256.order - b256.goodin;   // 지시256 − 입고256(266 폴드 포함)
  const raw257 = b256.goodin - g257eff;      // 입고256 − 열처리 유효입고(R1)
  const raw258 = g257eff - b258.goodin;      // 열처리 유효입고(R1) − 입고258
  // 하류증거 단조 보정 (C1/C2)
  const g258c = b258.goodin;
  const g257c = Math.max(g257eff, g258c);
  const g256c = Math.max(b256.goodin, g257c);
  const adj256 = b256.order - g256c;
  const adj257 = g256c - g257c;
  const adj258 = g257c - g258c;
  return {
    inflight,
    raw: { 256: raw256, 257: raw257, 258: raw258 },
    adjRaw: { 256: adj256, 257: adj257, 258: adj258 },
    pending: { 256: floor0(adj256), 257: floor0(adj257), 258: floor0(adj258) },
    // 이전공정입고 / 이공정입고 (드릴다운 컬럼) — 단조보정 유효입고 기준(행 산술 자기일관):
    //   가공=지시256/g256', 열처리=g256'/g257', 연삭=g257'/입고258
    prevIn: { 256: b256.order, 257: g256c, 258: g257c },
    thisIn: { 256: g256c, 257: g257c, 258: g258c },
  };
}

// ── 누적 금액(cumulative) 지원 — STAGE B 단일 단가경로 (C4/C5/C6/M8) ───────
// 각 공정 셀은 두 금액 + 미가격 수량을 가진다:
//   단독(amount)     = Σ(가격산정된 byPlan 행의 수량 × 이 공정 외주단가) — priced portion.
//   누적(cumAmount)  = Σ(전 단계 단가가 모두 있는 byPlan 행의 수량 × Σ(가공…이 공정 단가)).
//     가공 누적 = 수량 × 가공단가                    (== 단독, 상류 없음)
//     열처리 누적 = 수량 × (가공단가 + 열처리단가)
//     연삭 누적 = 수량 × (가공단가 + 열처리단가 + 연삭단가)
//   unpricedQty      = 필요한 단계 단가가 하나라도 결측이라 누적에서 제외된 수량 (0원 흡수 금지, C5).
// 상류 per-unit 단가는 연삭품번(wanSeq) 체인별 대표값 1개(buildRawUnitByWan — 매트릭스·트레이스 공용).
// (열처리에 대기하는 수량은 이미 가공을 통과했으므로 가공 금액이 누적에 포함된다 — 사용자 요구.)
/** 공정별 상류(이전) 공정 목록: 가공 이전 없음, 열처리 이전=가공, 연삭 이전=가공+열처리. */
export const UPSTREAM_PROCS = { 256: [], 257: [256], 258: [256, 257] };

/**
 * 연삭품번(wanSeq)별 대표 per-unit 외주단가 맵 구축 (모든 계획 스캔 — 진행대기 0 계획도 포함).
 * **단일 단가경로 (C4)**: 매트릭스 셀 누적·byPlan 누적·트레이스 행 누적이 전부 이 맵의 상류단가를 쓴다.
 * 대표 = (그 공정 지시수량 최대 계획)의 단가, 동률 시 ProdPlanNo 사전순, 그다음 단가 최소. 결정적.
 * @param {string} asOf 오늘(YYYYMMDD) — WorkDate 유효창 없을 때의 결정적 폴백 refDate (C6).
 * @returns {Map<number, {256?:number,257?:number,258?:number}>}
 */
function buildRawUnitByWan(plans, wcMap, priceMap, asOf) {
  const acc = new Map(); // wanSeq → proc → [{price, weight, planNo}]
  for (const p of plans.values()) {
    for (const proc of [256, 257, 258]) {
      const bp = p.byProc.get(proc);
      if (!bp) continue;
      const wc = bp.workCenterSeq != null ? wcMap.get(bp.workCenterSeq) : null;
      const custSeq = wc ? wc.custSeq : null;
      const price = priceFor(priceMap, custSeq, bp.goodItemSeq != null ? Number(bp.goodItemSeq) : null, proc, bp.workDate || '', asOf);
      if (price == null) continue;
      let m = acc.get(p.wanSeq);
      if (!m) { m = new Map(); acc.set(p.wanSeq, m); }
      let arr = m.get(proc);
      if (!arr) { arr = []; m.set(proc, arr); }
      arr.push({ price, weight: num(bp.order), planNo: String(p.prodPlanNo || '') });
    }
  }
  const out = new Map();
  for (const [wanSeq, m] of acc) {
    const u = {};
    for (const proc of [256, 257, 258]) {
      const arr = m.get(proc);
      if (!arr || !arr.length) continue;
      let best = null;
      for (const e of arr) {
        if (
          best === null ||
          e.weight > best.weight ||
          (e.weight === best.weight && e.planNo < best.planNo) ||
          (e.weight === best.weight && e.planNo === best.planNo && e.price < best.price)
        ) best = e;
      }
      u[proc] = best.price;
    }
    out.set(wanSeq, u);
  }
  return out;
}

/**
 * 한 드릴다운 행(수량 qty, 이 공정 단가 ownPrice)의 누적금액 — 매트릭스 byPlan·트레이스 공용 (C4).
 * **0원 블렌드 금지 (C5)**: 필요한 전 단계(자기 공정 + UPSTREAM_PROCS) 단가가 전부 있어야 산정.
 * 하나라도 결측이면 {null, null, fullyPriced:false} — 호출측이 그 수량을 unpricedQty로 명시 보고.
 * @param {number} proc 256|257|258
 * @param {number} qty 행 진행대기수량
 * @param {number|null} ownPrice 이 공정 행 단가 (priceFor 결과)
 * @param {{256?:number,257?:number,258?:number}} unit 그 연삭품번의 대표 per-unit 단가(buildRawUnitByWan)
 * @returns {{cumAmount:number|null, cumUnitPrice:number|null, fullyPriced:boolean}}
 */
export function cumForRow(proc, qty, ownPrice, unit) {
  if (ownPrice == null) return { cumAmount: null, cumUnitPrice: null, fullyPriced: false };
  const u = unit || {};
  let cu = ownPrice;
  for (const s of (UPSTREAM_PROCS[proc] || [])) {
    if (u[s] == null) return { cumAmount: null, cumUnitPrice: null, fullyPriced: false };
    cu += u[s];
  }
  return { cumAmount: qty * cu, cumUnitPrice: cu, fullyPriced: true };
}

/**
 * 결정적 단가 선택 (C6/M8 — 단일 규칙, 매트릭스·트레이스·완성재고 전부 이 함수 경유).
 * 후보(arr)는 이미 (CustSeq,ItemSeq,ProcSeq) 일치 + IsStop<>'1' + Price NOT NULL (SQL_OSP_PRICE_ALL).
 * 규칙: ① refDate = workDate 로 유효창(StartDate<=refDate<=EndDate) 탐색
 *       ② 없으면 refDate = asOf(오늘) 로 재탐색
 *       ③ 선택 = StartDate 최신 우선, StartDate 동률 시 MIN(Price)
 *       ④ 둘 다 유효창 없으면 null — 무순서 arr[0] 폴백 금지, 만료단가 적용 금지.
 * @param {Array<{price:number,start:string,end:string}>} arr 후보 단가 행
 * @param {string} workDate 대표 WO 작업일(YYYYMMDD, 없으면 '')
 * @param {string} asOf 오늘(YYYYMMDD)
 * @returns {number|null}
 */
export function resolvePrice(arr, workDate, asOf) {
  if (!arr || !arr.length) return null;
  const pick = (refDate) => {
    if (!refDate) return null;
    let best = null;
    for (const p of arr) {
      if (p.start && p.end && refDate >= p.start && refDate <= p.end) {
        if (best === null || p.start > best.start || (p.start === best.start && p.price < best.price)) best = p;
      }
    }
    return best;
  };
  const best = pick(workDate) || pick(asOf);
  return best ? best.price : null;
}

/** (CustSeq,ItemSeq,ProcSeq,WorkDate,asOf) → 외주단가. resolvePrice 규칙(위) 적용. 없으면 null. */
function priceFor(priceMap, custSeq, itemSeq, procSeq, workDate, asOf) {
  if (custSeq == null || itemSeq == null) return null;
  const arr = priceMap.get(custSeq + '|' + itemSeq + '|' + procSeq);
  return resolvePrice(arr, workDate, asOf);
}

/** 외주단가 맵: (CustSeq|ItemSeq|ProcSeq) → [{price,start,end}]. [PERF] TTL_MASTER_MS(10분) 캐시. */
function fetchPriceMap(pool, companySeq, noCache = false) {
  return cachedFetch(`price|${companySeq}`, TTL_MASTER_MS, async () => {
    const r = await pool.request().input('CompanySeq', sql.Int, companySeq).query(SQL_OSP_PRICE_ALL);
    const m = new Map();
    for (const row of r.recordset) {
      const k = Number(row.CustSeq) + '|' + Number(row.ItemSeq) + '|' + Number(row.ProcSeq);
      let a = m.get(k);
      if (!a) { a = []; m.set(k, a); }
      a.push({ price: num(row.Price), start: String(row.StartDate || ''), end: String(row.EndDate || '') });
    }
    return m;
  }, noCache);
}

/** 워크센터 맵: WorkCenterSeq → {workCenterName, custSeq, custName}. [PERF] TTL_MASTER_MS(10분) 캐시. */
function fetchWorkCenterMap(pool, companySeq, noCache = false) {
  return cachedFetch(`wc|${companySeq}`, TTL_MASTER_MS, async () => {
    const r = await pool.request().input('CompanySeq', sql.Int, companySeq).query(SQL_WORKCENTER);
    const m = new Map();
    for (const row of r.recordset) {
      m.set(Number(row.WorkCenterSeq), {
        workCenterName: (row.WorkCenterName || '').trim(),
        custSeq: row.CustSeq == null ? null : Number(row.CustSeq),
        custName: (row.CustName || '').trim(),
      });
    }
    return m;
  }, noCache);
}

/** 파워셀 맵: 연삭품번 ItemSeq(finalSeq) → 대표 파워셀 {pcNo, kijong}. [PERF] TTL_MASTER_MS(10분) 캐시 — BOM LIKE 스캔 ~1-2s. */
function fetchPowerCellMap(pool, companySeq, noCache = false) {
  return cachedFetch(`pc|${companySeq}`, TTL_MASTER_MS, async () => {
    const r = await pool.request().input('CompanySeq', sql.Int, companySeq).query(SQL_POWERCELL);
    const cand = new Map();
    for (const row of r.recordset) {
      const f = Number(row.finalSeq);
      let a = cand.get(f);
      if (!a) { a = []; cand.set(f, a); }
      a.push({ pcNo: String(row.pcNo || '').trim(), kijong: (row.pcKijong || '').trim() || null });
    }
    const map = new Map();
    for (const [f, list] of cand) {
      const rep = pickRepresentativePowerCell(list);
      if (rep) map.set(f, rep);
    }
    return map;
  }, noCache);
}

/** 완성재고 원천 행 조회. clsKijong = 품목 자신의 마스터 기종(M6).
 *  [PERF] TTL_LIVE_MS(20초) 캐시 (키에 asOf 포함 — 자정 경계 안전). */
function fetchCompletedRows(pool, companySeq, noCache = false) {
  const asOf = asOfToday();
  return cachedFetch(`completed|${companySeq}|${asOf}`, TTL_LIVE_MS, async () => {
    const r = await pool.request()
      .input('CompanySeq', sql.Int, companySeq)
      .input('AsOf', sql.NVarChar(8), asOf)
      .query(SQL_COMPLETED);
    return r.recordset.map((row) => ({
      itemSeq: Number(row.ItemSeq),
      itemNo: (row.ItemNo || '').trim(),
      itemName: (row.ItemName || '').trim(),
      spec: row.Spec || '',
      clsKijong: (row.clsKijong || '').trim() || null,
      prodPlanNo: row.ProdPlanNo || null,
      completed: num(row.completed),
      whSeq: Number(row.WHSeq),
      whName: (row.WHName || '').trim() || 'ATT제품자재창고',
      disused: Number(row.WHSeq) !== ATT_PRODUCT_WHSEQ, // 불용창고분 여부
    }));
  }, noCache);
}

/** [2026-07-03] 외주 불용창고 재공 리포트 (정보성 — 대기 컬럼 미가산). TTL_LIVE 캐시. */
function fetchDisusedWipReport(pool, companySeq, noCache = false) {
  return cachedFetch(`disusedwip|${companySeq}`, TTL_LIVE_MS, async () => {
    const r = await pool.request()
      .input('CompanySeq', sql.Int, companySeq)
      .query(SQL_DISUSED_WIP);
    return r.recordset.map((row) => ({
      whSeq: Number(row.WHSeq),
      whName: (row.WHName || '').trim(),
      qty: num(row.qty),
      items: Number(row.items),
    }));
  }, noCache);
}

/**
 * [2026-07-03 창고실물 대조] 공정별 외주창고 표준 실재고 조회 — TTL_LIVE_MS(20초) 캐시.
 * 반환: { 257: {byItem: Map<itemSeq,qty>, byWh: Map<whSeq,{whSeq,whName,qty}>, total},
 *         258: {...} } — Stage 키 = 소비 공정(257 열처리/258 연삭).
 * ⚠ 캐시 값 — 소비측에서 변형(mutate) 금지 (byWh 배열화 시 spread-copy 할 것).
 */
function fetchStageWhStock(pool, companySeq, noCache = false) {
  const asOf = asOfToday();
  return cachedFetch(`stagewh|${companySeq}|${asOf}`, TTL_LIVE_MS, async () => {
    const r = await pool.request()
      .input('CompanySeq', sql.Int, companySeq)
      .input('AsOf', sql.NVarChar(8), asOf)
      .query(SQL_STAGE_WH_STOCK);
    const stages = {
      257: { byItem: new Map(), byItemDisused: new Map(), byWh: new Map(), total: 0 },
      258: { byItem: new Map(), byItemDisused: new Map(), byWh: new Map(), total: 0 },
    };
    const disusedSet = {
      257: new Set(STAGE_WH_DISUSED[257]),
      258: new Set(STAGE_WH_DISUSED[258]),
    };
    for (const row of r.recordset) {
      const stage = Number(row.Stage);
      const st = stages[stage];
      if (!st) continue;
      const itemSeq = Number(row.ItemSeq);
      const q = num(row.qty);
      st.byItem.set(itemSeq, (st.byItem.get(itemSeq) || 0) + q);
      const whSeq = Number(row.WHSeq);
      // [C1 보조] 불용창고분 품목별 분리 집계 — matched 내 불용 기여(≈141) 표기용.
      if (disusedSet[stage].has(whSeq)) {
        st.byItemDisused.set(itemSeq, (st.byItemDisused.get(itemSeq) || 0) + q);
      }
      let w = st.byWh.get(whSeq);
      if (!w) { w = { whSeq, whName: (row.WHName || '').trim(), qty: 0 }; st.byWh.set(whSeq, w); }
      w.qty += q;
      st.total += q;
    }
    return stages;
  }, noCache);
}

/**
 * [RC8b] 하류완결 증거 이벤트 조회 — e1(완성창고 도착)/e2(조립 소비) per 품목 이벤트 목록.
 * 증거는 저변동(과거 이력 누적)이라 TTL_MASTER(10분) 캐시. 반환 배열은 일자 asc 정렬(결정적).
 * ⚠ 캐시 값 — 소비측에서 변형(mutate) 금지.
 * @returns {Promise<{e1: Map<number, Array<[string, number]>>, e2: Map<number, Array<[string, number]>>}>}
 */
function fetchDownstreamEvidence(pool, companySeq, noCache = false) {
  const asOf = asOfToday();
  return cachedFetch(`dsev|${companySeq}|${asOf}`, TTL_MASTER_MS, async () => {
    const r = await pool.request()
      .input('CompanySeq', sql.Int, companySeq)
      .input('AsOf', sql.NVarChar(8), asOf)
      .query(SQL_DOWNSTREAM_EVIDENCE);
    const e1 = new Map();
    const e2 = new Map();
    for (const row of r.recordset) {
      const m = Number(row.kind) === 1 ? e1 : e2;
      const itemSeq = Number(row.ItemSeq);
      let a = m.get(itemSeq);
      if (!a) { a = []; m.set(itemSeq, a); }
      a.push([String(row.d || '').trim(), num(row.q)]);
    }
    for (const m of [e1, e2]) {
      for (const a of m.values()) a.sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));
    }
    return { e1, e2 };
  }, noCache);
}

/** 공정 행의 '이전공정' byProc 대표 — 열처리(257)→가공(256, 266 폴드 포함),
 *  연삭(258)→열처리(257), 없으면 가공(256) 폴백. queryTrace prevBp 규칙과 동일(단일 원천). */
function prevBpOf(p, proc) {
  if (proc === 257) return p.byProc.get(256) || null;
  if (proc === 258) return p.byProc.get(257) || p.byProc.get(256) || null;
  return null;
}

/** 이전공정 대표 산출품목 ItemSeq (창고 실물 매칭 키). 없으면 null. */
function prevSeqOf(p, proc) {
  const bp = prevBpOf(p, proc);
  return bp && bp.goodItemSeq != null ? Number(bp.goodItemSeq) : null;
}

/**
 * [RC8b] plans 전체에서 하류완결 분리 lot 집합 산출 — queryMatrix/queryTrace 공용(동일 결과 보장).
 * 대상 = 기본뷰(R2/R3 아닌) lot 의 연삭(258) 대기. 증거 = 그 연삭품번(wanSeq)의 E1/E2 이벤트 중
 * lot lastTouch '이후' 합. 실물 = stage-258 창고(신진219+지큐2497+불용2300) 품목별 실재고.
 * @returns {Map<string, {e1After:number, e2After:number}>} 분리 lot key(wanSeq|PlanNo) → 증거 요약
 */
function buildDownstreamMap(plans, stageWh, evidence) {
  const physByItem = stageWh && stageWh[258] ? stageWh[258].byItem : new Map();
  const lots = [];
  for (const [key, p] of plans) {
    if (classifyFossil(p)) continue; // R2/R3 lot 은 이미 lot 단위 분리 — RC8b 대상 아님
    const grind = computePending(p).pending[258];
    if (grind <= 0) continue;
    const lastTouch = p.stats ? String(p.stats.lastTouch || '') : '';
    lots.push({
      key,
      prevSeq: prevSeqOf(p, 258),
      pendingQty: grind,
      lastTouch,
      planNo: String(p.prodPlanNo || ''),
      e1After: sumEventsAfter(evidence && evidence.e1 ? evidence.e1.get(p.wanSeq) : null, lastTouch),
      e2After: sumEventsAfter(evidence && evidence.e2 ? evidence.e2.get(p.wanSeq) : null, lastTouch),
    });
  }
  return computeDownstreamSeparation(lots, physByItem);
}

/**
 * [C1] 그 공정(257/258)의 '뷰와 동일한 lot 집합'에 대한 실물 배분 맵 —
 * queryMatrix/queryTrace 공용(동일 게이트·동일 배분 → 셀==Σ드릴다운 불변식이 실증/기록만에도 성립).
 * 게이트 = 매트릭스 셀 기여 조건과 동일: R2/R3(+258은 RC8b downstream) 잔재는 includeFossil=false 시 제외.
 * @returns {Map<string, number>} lot key → backedQty
 */
function computeBackedMapForProc(plans, proc, includeFossil, physByItem, downstreamMap) {
  const entries = [];
  for (const [key, p] of plans) {
    const reason = classifyFossil(p)
      || (proc === 258 && downstreamMap && downstreamMap.has(key) ? 'downstream' : null);
    if (reason && !includeFossil) continue;
    const q = computePending(p).pending[proc];
    if (q <= 0) continue;
    entries.push({
      key,
      prevSeq: prevSeqOf(p, proc),
      pendingQty: q,
      lastTouch: p.stats ? String(p.stats.lastTouch || '') : '',
      planNo: String(p.prodPlanNo || ''),
    });
  }
  return allocateBackedNewestFirst(entries, physByItem);
}

/**
 * [2026-07-03 창고실물 대조] 화면 기대수량 vs 창고 실물의 품목별 일치 수량 (순수 함수 — 단위 테스트 대상).
 * matchQty = Σ_품목 min(화면 기대수량, 창고 실재고). 실물에 없는 품목은 0 기여 (0-safe).
 * @param {Map<number, number>} screenByItem 품목별 화면 대기 기대수량
 * @param {Map<number, number>} physicalByItem 품목별 창고 실재고
 * @returns {number}
 */
export function matchQtySum(screenByItem, physicalByItem) {
  let s = 0;
  if (!screenByItem || !physicalByItem) return 0;
  for (const [itemSeq, q] of screenByItem) {
    s += Math.min(num(q), num(physicalByItem.get(itemSeq)));
  }
  return s;
}

/** 연삭품번 유니버스(258 FU4 비취소 WO 이력 전 품목) 조회 — allWan 소스 (C3). [PERF] TTL_MASTER_MS(10분) 캐시. */
function fetchWanUniverse(pool, companySeq, noCache = false) {
  return cachedFetch(`universe|${companySeq}`, TTL_MASTER_MS, async () => {
    const r = await pool.request()
      .input('CompanySeq', sql.Int, companySeq)
      .query(SQL_WAN_UNIVERSE);
    return r.recordset.map((row) => ({
      wanSeq: Number(row.wanSeq),
      wanNo: (row.wanNo || '').trim(),
      wanName: (row.wanName || '').trim(),
      clsKijong: (row.clsKijong || '').trim() || null,
    }));
  }, noCache);
}

/**
 * 기종 해석 — 연삭품번(root) 마스터(_TDAItemClass) 최우선, 없으면 품번접두 폴백.
 * @param {{clsKijong:string|null, wanNo:string}} args
 * @returns {string}
 */
function resolveKijong({ clsKijong, wanNo }) {
  if (clsKijong) return clsKijong;
  const byNo = resolveModelFromItemNo(wanNo);
  return byNo || '미상';
}

/**
 * 기종×연삭품번(리비전)×부품×공정 진행대기 매트릭스 (생산계획 기준, 리비전 분리).
 * 셀 = per (연삭품번 리비전) 공정별 진행대기(= Σ per-PlanNo floored). drilldown Σ == 셀.
 * 완성재고 = ATT 제품자재창고 실재고 ∩ 258 최종부품 (기존 유지).
 * [2026-07-03 R2/R3] includeFossil=false(기본): 기록잔재(fossil) lot 은 cells/summary 집계에서 제외
 *   (분리이지 삭제 아님 — fossilReport 로 항상 노출). includeFossil=true: 포함 집계 + byPlan 행에
 *   isFossil/fossilReason 플래그, 셀에 fossilQty(잔재 기여분). 두 상태 모두 셀==Σ드릴다운 성립.
 * @param {import('mssql').ConnectionPool} pool
 * @param {{companySeq?: number, factUnit?: number, fromDate?: string, noCache?: boolean, includeFossil?: boolean}} opts
 *   noCache=true 시 서버 캐시(TTL) 우회 실 조회 — 검증/디버깅용.
 * @returns {Promise<{cells, summary, completed, completedSummary, fossilReport, warehouseActual, negativeReport, kijongCoverage, revisionSeparation, reconciliation, amountCoverage, powerCellCoverage}>}
 */
export async function queryMatrix(pool, opts = {}) {
  const companySeq = opts.companySeq ?? 1;
  const noCache = !!opts.noCache;
  const includeFossil = !!opts.includeFossil;
  const asOf = asOfToday(); // 단가 폴백 refDate (C6) — 매트릭스·트레이스 동일 규칙

  const [{ plans }, wcMap, priceMap, pcMap, completedRows, universeRows, disusedWipReport, stageWh, dsEvidence] = await Promise.all([
    fetchPlanProcRows(pool, companySeq, noCache),
    fetchWorkCenterMap(pool, companySeq, noCache),
    fetchPriceMap(pool, companySeq, noCache),
    fetchPowerCellMap(pool, companySeq, noCache),
    fetchCompletedRows(pool, companySeq, noCache),
    fetchWanUniverse(pool, companySeq, noCache),
    fetchDisusedWipReport(pool, companySeq, noCache),
    fetchStageWhStock(pool, companySeq, noCache),
    fetchDownstreamEvidence(pool, companySeq, noCache),
  ]);

  // [RC8b] 하류완결 분리 lot 집합 (연삭 258 컬럼 한정) — 토글과 무관하게 항상 산출(리포트용).
  const downstreamMap = buildDownstreamMap(plans, stageWh, dsEvidence);
  // [C1] 실물 배분 맵 (257/258) — 뷰(includeFossil)와 동일 lot 집합에 newest-first 배분.
  const backedByProc = {
    257: computeBackedMapForProc(plans, 257, includeFossil,
      stageWh && stageWh[257] ? stageWh[257].byItem : new Map(), null),
    258: computeBackedMapForProc(plans, 258, includeFossil,
      stageWh && stageWh[258] ? stageWh[258].byItem : new Map(), downstreamMap),
  };

  // 대표 파워셀(연삭품번 ItemSeq 기준) 및 기종.
  const pcForWan = (wanSeq) => pcMap.get(Number(wanSeq)) || null;

  // (wanSeq) → 셀 누적 {model, wanNo, wanName, part, powerCell, proc→{pendingQty, amount, amountKnown, byPlan[]}}
  const wanMeta = new Map(); // wanSeq → {wanNo, wanName, part, model, powerCell}
  const cellMap = new Map(); // wanSeq+'|'+proc → {pendingQty, amount, amountKnown, byPlan:[]}
  // [M7] 전 플랜 스케일, 단조보정 전 원시 음수 전량 집계 (in-flight 필터로 은닉 금지)
  const negative = { 256: { count: 0, mag: 0 }, 257: { count: 0, mag: 0 }, 258: { count: 0, mag: 0 } };
  // 단조보정 후에도 floor된 잔여(지시256 < 유효입고 g256' = 초과입고) — 정직 보고용
  const flooredAfter = { 256: { count: 0, mag: 0 } };
  // [R2/R3] 기록잔재(fossil) 집계 — 토글과 무관하게 항상 산출(분리이지 삭제 아님).
  const fossilAgg = {
    256: { lots: 0, qty: 0, amount: 0 },
    257: { lots: 0, qty: 0, amount: 0 },
    258: { lots: 0, qty: 0, amount: 0 },
  };
  const fossilByReason = {
    cancelled: { lots: 0, qty: 0 },
    aged: { lots: 0, qty: 0 },
    // [RC8b] downstream = 하류완결 자동분리 — lot 전체가 아닌 '연삭(258) 컬럼 기여분만' 분리.
    downstream: { lots: 0, qty: 0 },
  };
  // [2026-07-03 창고실물 대조] 공정(257/258)별 이전공정품번(itemSeq) 화면 기대수량 —
  //   표시 중인 cells 와 동일 lot set(동일 fossil 게이트)에서만 누적 → 요청의 includeFossil 상태와 일관.
  const screenByItem = { 257: new Map(), 258: new Map() };

  const ensureMeta = (p) => {
    let m = wanMeta.get(p.wanSeq);
    if (!m) {
      const model = resolveKijong({ clsKijong: p.clsKijong, wanNo: p.wanNo });
      const part = classifyPart(p.wanName);
      const rep = pcForWan(p.wanSeq);
      m = {
        wanNo: p.wanNo,
        wanName: p.wanName,
        part: part !== '기타' ? part : classifyPart(p.wanNo),
        model,
        powerCell: rep,
      };
      wanMeta.set(p.wanSeq, m);
    }
    return m;
  };

  for (const [lotKey, p] of plans) {
    const res = computePending(p);
    // [M2] in-flight 필터 제거 — 전 플랜 집계. 완료 롯트는 단조보정 후 자연히 전 공정 0.
    const meta = ensureMeta(p);
    // [R2/R3] 기록잔재 분류 — 전 컬럼(가공·열처리·연삭)에 일관 적용.
    const fossilReason = classifyFossil(p);
    // [RC8b] 하류완결 분리 — R2/R3 가 아닌 lot 의 '연삭(258) 컬럼'만 분리 (가공/열처리 기여 유지).
    const isDownstream = !fossilReason && downstreamMap.has(lotKey);
    if (fossilReason && (res.pending[256] > 0 || res.pending[257] > 0 || res.pending[258] > 0)) {
      fossilByReason[fossilReason].lots += 1;
      fossilByReason[fossilReason].qty += res.pending[256] + res.pending[257] + res.pending[258];
    } else if (isDownstream && res.pending[258] > 0) {
      fossilByReason.downstream.lots += 1;
      fossilByReason.downstream.qty += res.pending[258]; // 258 컬럼 기여분만 (lot 전체 아님)
    }
    for (const proc of [256, 257, 258]) {
      const q = res.pending[proc];
      const rawv = res.raw[proc];
      if (rawv < -1e-9) { negative[proc].count += 1; negative[proc].mag += rawv; }
      if (proc === 256 && res.adjRaw[256] < -1e-9) {
        flooredAfter[256].count += 1; flooredAfter[256].mag += res.adjRaw[256];
      }
      if (q <= 0) continue; // 0 진행대기는 셀/드릴다운에 미기여 (행 표현은 allWan이 담당)
      // 외주처 + 외주단가: 진행대기 공정의 WO 대표 goodItemSeq/workCenter/workDate (결정적 대표, M8).
      const bp = p.byProc.get(proc) || {};
      const wc = bp.workCenterSeq != null ? wcMap.get(bp.workCenterSeq) : null;
      const custSeq = wc ? wc.custSeq : null;
      const price = priceFor(priceMap, custSeq, bp.goodItemSeq != null ? Number(bp.goodItemSeq) : null, proc, bp.workDate || '', asOf);
      const priced = price != null;
      const amt = priced ? q * price : 0;
      // [RC8b] 행 단위 잔재 사유 — R2/R3 는 lot 전체, downstream 은 258 행만.
      const rowFossilReason = fossilReason || (proc === 258 && isDownstream ? 'downstream' : null);
      if (rowFossilReason) {
        // fossilReport 는 토글과 무관하게 항상 집계 — 분리이지 삭제가 아님.
        fossilAgg[proc].lots += 1;
        fossilAgg[proc].qty += q;
        if (priced) fossilAgg[proc].amount += amt;
        if (!includeFossil) continue; // 기본 뷰: 기록잔재 lot 은 셀/드릴다운 동시 제외 (Σ==셀 유지)
      }
      // [2026-07-03 창고실물 대조] 화면 기대수량 누적 — 이전공정품번(대기 실물이 창고에 앉아있는 품번) 기준.
      //   열처리(257) 행 → 가공(256; 266 폴드 포함) 산출품, 연삭(258) 행 → 열처리(257) 산출품(없으면 256 폴백).
      //   queryTrace 의 prevBp 규칙과 동일(prevSeqOf 단일 원천) — 셀에 기여하는 바로 이 지점에서
      //   누적(표시 lot set 과 정확히 동일 — RC8b 분리 후 잔존 lot 만).
      // [C1] 실물 배분 — 뷰와 동일 lot 집합에 대한 newest-first 배분 맵 lookup.
      let backedQty = null, paperQty = null;
      if (proc === 257 || proc === 258) {
        const prevSeq = prevSeqOf(p, proc);
        if (prevSeq != null) {
          const m = screenByItem[proc];
          m.set(prevSeq, (m.get(prevSeq) || 0) + q);
        }
        const b = backedByProc[proc].get(lotKey);
        backedQty = b == null ? 0 : b;
        paperQty = q - backedQty;
      }
      const ck = p.wanSeq + '|' + proc;
      let cell = cellMap.get(ck);
      if (!cell) { cell = { pendingQty: 0, amount: 0, amountKnown: false, fossilQty: 0, byPlan: [] }; cellMap.set(ck, cell); }
      cell.pendingQty += q;
      if (priced) { cell.amount += amt; cell.amountKnown = true; }
      if (rowFossilReason) cell.fossilQty += q; // includeFossil=true 시 잔재 기여분(셀 배지용)
      cell.byPlan.push({
        prodPlanNo: p.prodPlanNo,
        // [STAGE B] 공정품번 = 그 공정 산출품목(가공=XP-AB 가공품 / 열처리=열처리품 / 연삭=연삭품번).
        itemNo: bp.procItemNo || meta.wanNo,
        itemName: bp.procItemName || meta.wanName,
        wanNo: meta.wanNo, // 연삭품번(행 그룹 컨텍스트)
        vendorName: wc ? (wc.custName || wc.workCenterName || '') : '',
        prevIn: res.prevIn[proc],
        thisIn: res.thisIn[proc],
        pendingQty: q,
        // [C1] 실증(실물 배분)/기록만 분리 — 257/258 행만 (가공은 창고 매핑 없음 → null).
        backedQty,
        paperQty,
        unitPrice: priced ? price : null,
        amount: priced ? amt : null,
        // [R2/R3/RC8b] 기록잔재 플래그 — includeFossil=true 로 포함된 잔재 행에만 truthy (드릴다운 배지용).
        isFossil: !!rowFossilReason,
        fossilReason: rowFossilReason || null,
        // [C1/RC8b] lot 최종활동일 — '실물부족' 배지(현행 2025~ lot)·연대 판단용.
        lastTouch: p.stats ? String(p.stats.lastTouch || '') : '',
        // 감사 필드(C6/M8 재검증용): 단가 매칭 입력 3요소 — 외부 감사가 resolvePrice 규칙 준수를 재유도 가능.
        workDate: bp.workDate || '',
        custSeq,
        goodItemSeq: bp.goodItemSeq != null ? Number(bp.goodItemSeq) : null,
      });
    }
  }

  // 연삭품번별 per-unit 외주단가(가공/열처리/연삭) 확정 — 누적금액 산출용.
  // [C4 단일 단가경로] 상류단가 = buildRawUnitByWan 하나만 사용 (effUnit/resolveUnitByWan 폐지 —
  //   셀 금액/수량 블렌드는 미가격 수량의 0원을 단가에 오염시켰음). 트레이스(queryTrace)와 동일 맵.
  const unitByWan = buildRawUnitByWan(plans, wcMap, priceMap, asOf);

  // 셀 배열화.
  const cells = [];
  for (const [ck, cell] of cellMap) {
    const [wanSeqStr, procStr] = ck.split('|');
    const wanSeq = Number(wanSeqStr);
    const proc = Number(procStr);
    const meta = wanMeta.get(wanSeq);
    const unit = unitByWan.get(wanSeq) || {};
    // [C5] 드릴다운(byPlan) 행별 누적: 전 단계(자기+상류) 단가가 모두 있는 행만 산정(cumForRow).
    //   결측 행 수량은 0원 흡수 대신 unpricedQty로 명시 보고. Σ(byPlan.cumAmount)==셀.cumAmount 정확.
    // [C1] 실증(backed) 합·금액: 셀 backedQty == Σ(rows.backedQty) 불변식은 여기 합산으로 구조 보장.
    //   backedAmount/backedCumAmount = '실증수량 기준' 금액(주 표기용) — 단가 정책은 기존과 동일
    //   (단독 = 단가 있는 행만, 누적 = 전 단계 단가 완비 행만; 미가격 행의 실증수량은 금액 미산정).
    let cumSum = 0, cumKnown = false, unpricedQty = 0, ownUnpricedQty = 0;
    let hasSplit = false, backedSum = 0, paperSum = 0;
    let backedAmountSum = 0, backedAmountKnown = false, backedCumSum = 0, backedCumKnown = false;
    const byPlan = cell.byPlan.map((r) => {
      const rc = cumForRow(proc, r.pendingQty, r.unitPrice, unit);
      if (rc.fullyPriced) { cumSum += rc.cumAmount; cumKnown = true; }
      else unpricedQty += r.pendingQty;
      if (r.unitPrice == null) ownUnpricedQty += r.pendingQty;
      let backedAmount = null, backedCumAmount = null;
      if (r.backedQty != null) {
        hasSplit = true;
        backedSum += r.backedQty;
        paperSum += r.paperQty;
        if (r.unitPrice != null) {
          backedAmount = r.backedQty * r.unitPrice;
          backedAmountSum += backedAmount; backedAmountKnown = true;
        }
        if (rc.fullyPriced) {
          backedCumAmount = r.backedQty * rc.cumUnitPrice;
          backedCumSum += backedCumAmount; backedCumKnown = true;
        }
      }
      return { ...r, cumAmount: rc.cumAmount, cumUnitPrice: rc.cumUnitPrice, backedAmount, backedCumAmount };
    }).sort((a, b) => b.pendingQty - a.pendingQty
      || (String(a.prodPlanNo) < String(b.prodPlanNo) ? 1 : String(a.prodPlanNo) > String(b.prodPlanNo) ? -1 : 0)); // [M8] 동률 시 PlanNo desc — 행순서 무관 결정적(트레이스와 동일 정렬)
    const cumAmount = cumKnown ? cumSum : null;
    const cumPricedQty = cell.pendingQty - unpricedQty;
    cells.push({
      wanSeq,
      model: meta.powerCell && meta.powerCell.kijong ? meta.powerCell.kijong : meta.model,
      cellKijong: meta.model,
      wanNo: meta.wanNo,
      wanDisplayNo: meta.wanNo, // 리비전 분리 — 표시 = 실 리비전 품번 그대로
      part: meta.part,
      ownPart: meta.part,
      itemName: meta.wanName,
      proc,
      procName: PROC_MAP[proc] || String(proc),
      pendingQty: cell.pendingQty,
      // [C1] 실증/기록만 분리 (열처리/연삭만; 가공은 null = 분리 비대상).
      //   backedQty = 창고 실물 배분분(실행가능), paperQty = 기록만. backed+paper == pendingQty.
      backedQty: hasSplit ? backedSum : null,
      paperQty: hasSplit ? paperSum : null,
      backedAmount: hasSplit && backedAmountKnown ? backedAmountSum : null,     // 실증수량 기준 단독금액
      backedCumAmount: hasSplit && backedCumKnown ? backedCumSum : null,        // 실증수량 기준 누적금액
      amount: cell.amountKnown ? cell.amount : null,   // 단독(내 단가, priced portion)
      cumAmount,                                       // 누적(가공…이 공정, 전 단계 가격산정 수량만)
      cumUnitPrice: cumKnown && cumPricedQty > 0 ? cumSum / cumPricedQty : null, // 참고(가중평균)
      unpricedQty,                                     // 누적에서 제외된 미가격 수량 (C5/M4 정직 보고)
      ownUnpricedQty,                                  // 단독(이 공정 단가) 결측 수량 (⊆ unpricedQty)
      fossilQty: cell.fossilQty || 0,                  // [R2/R3] includeFossil=true 시 잔재 기여 수량(배지)
      powerCell: meta.powerCell || null,
      byPlan,
    });
  }
  // [M8] 셀 배열 순서도 SQL 행순서 무관 결정적: 연삭품번 asc → wanSeq asc → 공정 asc.
  cells.sort((a, b) => (a.wanNo < b.wanNo ? -1 : a.wanNo > b.wanNo ? 1 : 0) || a.wanSeq - b.wanSeq || a.proc - b.proc);

  // 공정별 요약(단독/누적/미가격).
  const sumMap = new Map();
  for (const c of cells) {
    let s = sumMap.get(c.proc);
    if (!s) {
      s = {
        proc: c.proc, procName: c.procName, pendingQty: 0, amount: 0, cumAmount: 0, unpricedQty: 0, ownUnpricedQty: 0,
        // [C1] 실증/기록만 합 — 가공(분리 비대상)은 null 유지.
        backedQty: null, paperQty: null, backedAmount: 0, backedCumAmount: 0,
      };
      sumMap.set(c.proc, s);
    }
    s.pendingQty += c.pendingQty;
    s.amount += c.amount || 0;
    s.cumAmount += c.cumAmount || 0;
    s.unpricedQty += c.unpricedQty || 0;
    s.ownUnpricedQty += c.ownUnpricedQty || 0;
    if (c.backedQty != null) {
      s.backedQty = (s.backedQty || 0) + c.backedQty;
      s.paperQty = (s.paperQty || 0) + c.paperQty;
      s.backedAmount += c.backedAmount || 0;
      s.backedCumAmount += c.backedCumAmount || 0;
    }
  }
  const summary = Array.from(sumMap.values()).sort((a, b) => a.proc - b.proc);

  // 완성재고 = WH3 실재고 ∩ 258 최종부품. (기종/부품/파워셀은 연삭품번 ItemSeq로 매칭.)
  // [M6] 진행대기 계획 메타가 없는 완성 전용 행의 기종 = 품목 자신의 마스터(_TDAItemClass→_TDAUMinor).
  //   kijongFromMaster=true 행은 화면 그룹 기종도 마스터 기종을 쓴다(파워셀 기종으로 덮지 않음).
  const completedMap = new Map(); // wanSeq+'|'+part → {model, wanNo, part, completedQty, powerCell, itemName}
  let completedTotal = 0;
  for (const r of completedRows) {
    const wanSeq = r.itemSeq;
    const meta = wanMeta.get(wanSeq);
    const model = meta ? meta.model
      : resolveKijong({ clsKijong: r.clsKijong, wanNo: r.itemNo });
    const part = meta ? meta.part
      : (classifyPart(r.itemName) !== '기타' ? classifyPart(r.itemName) : classifyPart(r.itemNo));
    const rep = meta ? meta.powerCell : pcForWan(wanSeq);
    const itemName = meta ? meta.wanName : r.itemName;
    const key = wanSeq + '|' + part;
    let e = completedMap.get(key);
    if (!e) { e = { wanSeq, model, wanNo: r.itemNo, part, completedQty: 0, disusedQty: 0, powerCell: rep, itemName, fromMaster: !meta }; completedMap.set(key, e); }
    e.completedQty += num(r.completed);
    if (r.disused) e.disusedQty += num(r.completed); // [2026-07-03] 불용창고분 분리 집계
    completedTotal += num(r.completed);
  }
  // [STAGE B] 완성재고 재고금액 = 수량 × 누적 외주가공비(가공+열처리+연삭 대표단가 합 — 동일 리졸버 unitByWan).
  //   기준: 외주 누적원가(누적단가 합) — 장부 재고금액(_TLG* Amt)이 아님 (리드 결정).
  //   3단가 중 하나라도 결측이면 미가격(null) — 0원 흡수 금지, unpricedQty로 명시 보고 (C5 동일 정책).
  let completedStockAmount = 0, completedUnpricedQty = 0;
  const completed = Array.from(completedMap.values()).map((e) => {
    const u = unitByWan.get(Number(e.wanSeq)) || {};
    const fully = u[256] != null && u[257] != null && u[258] != null;
    const stockUnitPrice = fully ? u[256] + u[257] + u[258] : null;
    const stockAmount = fully ? e.completedQty * stockUnitPrice : null;
    if (fully) completedStockAmount += stockAmount;
    else completedUnpricedQty += e.completedQty;
    return {
      wanSeq: e.wanSeq,
      model: e.fromMaster ? e.model : (e.powerCell && e.powerCell.kijong ? e.powerCell.kijong : e.model),
      cellKijong: e.model,
      kijongFromMaster: !!e.fromMaster,
      wanNo: e.wanNo,
      wanDisplayNo: e.wanNo,
      part: e.part,
      ownPart: e.part,
      itemName: e.itemName,
      completedQty: e.completedQty,
      disusedQty: e.disusedQty, // [2026-07-03] 그중 불용창고분 (완성재고에 포함, 구분 표기용)
      stockAmount,        // 재고금액 = 수량 × (가공+열처리+연삭 단가 합), 미가격이면 null
      stockUnitPrice,     // 누적 per-unit 단가(참고)
      powerCell: e.powerCell || null,
    };
  });
  const completedDisusedTotal = completed.reduce((s, e) => s + (e.disusedQty || 0), 0);
  const completedSummary = {
    proc: COMPLETED_PROC, procName: '완성재고', pendingQty: completedTotal,
    stockAmount: completedStockAmount, unpricedQty: completedUnpricedQty,
    disusedQty: completedDisusedTotal, // 총합 중 불용창고분
  };

  // ── [C3] 전 연삭품번 유니버스 행(allWan): 활동(대기/재고) 0이어도 행 표현 가능해야 함 ──
  //   구성 = plan-데이터 wan ∪ 258-WO 유니버스 ∪ 완성재고 wan. 화면 기본 필터는 활동 0 행 숨김(토글).
  const activeWan = new Set(); // pending 셀 또는 완성재고 보유 wanSeq
  for (const ck of cellMap.keys()) activeWan.add(Number(ck.split('|')[0]));
  for (const e of completedMap.values()) activeWan.add(Number(e.wanSeq));
  const allWanMap = new Map(); // wanSeq → 행 메타
  const addWanRow = (wanSeq, entry) => { if (!allWanMap.has(wanSeq)) allWanMap.set(wanSeq, entry); };
  for (const [wanSeq, meta] of wanMeta) {
    addWanRow(wanSeq, {
      wanSeq,
      model: meta.powerCell && meta.powerCell.kijong ? meta.powerCell.kijong : meta.model,
      cellKijong: meta.model,
      kijongFromMaster: false,
      wanNo: meta.wanNo,
      wanDisplayNo: meta.wanNo,
      part: meta.part,
      ownPart: meta.part,
      itemName: meta.wanName,
      powerCell: meta.powerCell || null,
      hasActivity: activeWan.has(wanSeq),
    });
  }
  for (const c of completed) {
    addWanRow(Number(c.wanSeq), { ...c, hasActivity: true });
  }
  for (const u of universeRows) {
    if (allWanMap.has(u.wanSeq)) continue;
    // 유니버스 전용(활동·플랜 데이터 없음): 기종 = 품목 마스터(M6과 동일 원천), 부품 = OWN 품명 분류.
    const model = resolveKijong({ clsKijong: u.clsKijong, wanNo: u.wanNo });
    const part = classifyPart(u.wanName) !== '기타' ? classifyPart(u.wanName) : classifyPart(u.wanNo);
    allWanMap.set(u.wanSeq, {
      wanSeq: u.wanSeq,
      model,
      cellKijong: model,
      kijongFromMaster: true,
      wanNo: u.wanNo,
      wanDisplayNo: u.wanNo,
      part,
      ownPart: part,
      itemName: u.wanName,
      powerCell: pcForWan(u.wanSeq),
      hasActivity: false,
    });
  }
  const allWan = Array.from(allWanMap.values());
  // [M8/PERF] allWan 도 SQL 행순서 무관 결정적 정렬(연삭품번 asc → wanSeq asc) — cells 와 동일 정책.
  //   (내용 불변 — 정렬만. 화면 pivot은 자체 정렬하므로 표시 영향 없음.)
  allWan.sort((a, b) => (a.wanNo < b.wanNo ? -1 : a.wanNo > b.wanNo ? 1 : 0) || a.wanSeq - b.wanSeq);
  const rowCounts = {
    activeWan: activeWan.size,                 // 기본 표시(활동 있음) 품번 수
    universe258: universeRows.length,          // 258 WO 이력 유니버스(감사 기준 961)
    allWan: allWan.length,                     // 전체 표현 가능 행(plan∪universe∪완성)
  };

  // ── [2026-07-03] 창고실물 대조 (열처리/연삭 카드 배지 소스) ─────────────
  //   physicalQty = 그 공정 외주창고(STAGE_WH, 불용 포함) 표준 실재고 합.
  //   matchQty    = Σ_품목 min(화면 기대수량, 실재고) — 품목 단위 정직 대조(초과분 상쇄 없음).
  //   matchPct    = matchQty / physicalQty — "실물커버"(실물 중 화면에도 잡힌 비율).
  //   screenPct   = matchQty / screenQty  — "장부실증률"(화면 대기 중 실물로 뒷받침되는 비율).
  //     [2026-07-03 사용자 지적] 연삭은 matchPct 96%인데 대기(5,965)≫실물(2,615)라 오해 소지 —
  //     경보 지표는 screenPct(연삭 ~42%)가 맞음. 갭의 몸통 = 제2화석층(2022~24 기록만 잔존) +
  //     SCM 실적 기록시차 (MISUNG_BRIDGE §2-3, WAREHOUSE_RECON).
  const warehouseActual = {};
  for (const proc of [257, 258]) {
    const st = stageWh ? stageWh[proc] : null;
    const physicalQty = st ? st.total : 0;
    const matchQty = st ? matchQtySum(screenByItem[proc], st.byItem) : 0;
    let screenQty = 0;
    for (const q of screenByItem[proc].values()) screenQty += q;
    // [C1 보조] 불용창고(2299/2300) 실물과 그중 matched 기여분 — '진행 가능' 오독 방지 표기.
    let disusedPhysicalQty = 0;
    if (st) for (const q of st.byItemDisused.values()) disusedPhysicalQty += q;
    const disusedMatchQty = st ? disusedMatchSum(screenByItem[proc], st.byItem, st.byItemDisused) : 0;
    warehouseActual[proc] = {
      proc,
      procName: PROC_MAP[proc],
      physicalQty,
      matchQty, // == Σ(cells.backedQty) — C1 배분의 품목합 구조적 동치 (검증 게이트)
      screenQty, // 화면 대기 총량(동일 lot set — RC8b 분리 후 잔존 기준)
      matchPct: physicalQty > 0 ? matchQty / physicalQty : 0,
      screenPct: screenQty > 0 ? matchQty / screenQty : 0, // 장부실증률 — 카드 전면 지표
      disusedPhysicalQty, // 불용창고 실물 (physicalQty 에 포함)
      disusedMatchQty,    // 그중 matched(실증)에 기여한 양 — 불용 소재를 '진행 가능'으로 오독 주의
      byWh: st
        ? Array.from(st.byWh.values()).map((w) => ({ ...w })).sort((a, b) => a.whSeq - b.whSeq)
        : [],
    };
  }

  // ── [R2/R3] 기록잔재 리포트 — 토글과 무관하게 항상 노출 (분리이지 삭제 아님) ──
  const fossilReport = {
    included: includeFossil, // true = 현재 cells/summary 에 잔재가 포함돼 있음(토글 ON)
    agedCutoff: FOSSIL_AGED_CUTOFF,
    downstreamEraCutoff: DOWNSTREAM_ERA_CUTOFF, // [RC8b]
    byProc: [256, 257, 258].map((proc) => ({
      proc, procName: PROC_MAP[proc],
      lots: fossilAgg[proc].lots, qty: fossilAgg[proc].qty, amount: fossilAgg[proc].amount,
    })),
    // cancelled=R2(취소마감) / aged=R3(≤2013 방치) — lot 단위(전 컬럼 합).
    // downstream=RC8b(하류완결) — 연삭(258) 컬럼 기여분만 (같은 lot 의 가공/열처리는 잔존).
    byReason: fossilByReason,
    note: 'R2=수취 전량 취소지시 귀속+하류(257/258) WO 전무, R3=최종 WO WorkDate ≤ 2013-12-31. '
      + 'RC8b(downstream)=연삭 한정: 하류완결 증거 수량충분(완성창고 도착∪조립소비 ≥ lot 전량, 최종활동 이후) '
      + '∧ 최종활동 ≤ 2024-12-31 ∧ 실물 하한 보전(품목 실물 커버를 침범하는 분리 금지 — 오분리 0 구조 보장, '
      + 'YEONSAK_VERDICT §3). 2022~24 층의 잔여분은 실물 혼재로 자동 분리 금지 — 운영 정리 대상.',
  };

  // ── 리포트: 음수/정합성/리비전분리/기종/금액/파워셀 ─────────────────────
  const negativeReport = {
    가공: negative[256], 열처리: negative[257], 연삭: negative[258],
    scope: 'ALL plans, 단조보정 전 원시 raw (M7: in-flight 필터 없이 전량 보고)',
    flooredAfterCorrection: { 가공: flooredAfter[256] },
    note: '음수 = 하류입고 > 상류입고(비단조 기록). 표시수량은 단조보정(g257\'=max(g257,g258), g256\'=max(g256,g257\'))으로 흡수 — floor 은닉 아님. flooredAfterCorrection = 보정 후에도 지시256<유효입고로 floor된 잔여(초과입고 또는 256 지시기록 부재 — 대부분 2011~2013 부분공정 기록).',
  };

  // 정합성(reconciliation): 각 셀의 pendingQty == Σ(byPlan.pendingQty)?
  let reconMismatch = 0;
  for (const c of cells) {
    const s = c.byPlan.reduce((a, r) => a + r.pendingQty, 0);
    if (Math.abs(s - c.pendingQty) > 1e-6) reconMismatch += 1;
  }
  const reconciliation = { totalCells: cells.length, mismatchCells: reconMismatch };

  // 리비전 분리: distinct wanNo(리비전 포함) 수 vs distinct base 수.
  const wanSet = new Set(); const baseSet = new Set();
  for (const c of cells) { wanSet.add(c.wanNo); baseSet.add(baseWanNo(c.wanNo)); }
  const revisionSeparation = {
    distinctWanNo: wanSet.size,
    distinctBase: baseSet.size,
    revisionCollapsed: false,
  };

  // 기종 커버리지.
  let kClass = 0, kOther = 0;
  const seenWan = new Set();
  for (const c of cells) {
    if (seenWan.has(c.wanSeq)) continue; seenWan.add(c.wanSeq);
    const meta = wanMeta.get(c.wanSeq);
    if (meta && meta.model !== '미상' && meta.clsKijong !== null) kClass += 1;
    else if (meta && meta.model !== '미상') kClass += 1;
    else kOther += 1;
  }
  const kijongCoverage = { distinctWan: seenWan.size, resolved: kClass, unresolved: kOther };

  // 금액 커버리지(단독/누적) + 연삭품번별 3공정 단가 커버리지.
  let pricedCells = 0, totalAmount = 0, cumPricedCells = 0, totalCumAmount = 0;
  for (const c of cells) {
    if (c.amount != null) { pricedCells += 1; totalAmount += c.amount; }
    if (c.cumAmount != null) { cumPricedCells += 1; totalCumAmount += c.cumAmount; }
  }
  // 연삭품번 단위: 가공/열처리/연삭 3단가 모두/일부/전무 보유.
  let full3 = 0, partial = 0, none = 0;
  const wanSeen = new Set();
  for (const c of cells) {
    if (wanSeen.has(c.wanSeq)) continue; wanSeen.add(c.wanSeq);
    const u = unitByWan.get(c.wanSeq) || {};
    const have = [256, 257, 258].filter((s) => u[s] != null).length;
    if (have === 3) full3 += 1; else if (have > 0) partial += 1; else none += 1;
  }
  let totalUnpricedQty = 0, totalOwnUnpricedQty = 0;
  for (const c of cells) { totalUnpricedQty += c.unpricedQty || 0; totalOwnUnpricedQty += c.ownUnpricedQty || 0; }
  const amountCoverage = {
    totalCells: cells.length, pricedCells, totalAmount,
    cumPricedCells, totalCumAmount,
    // [M4] 정직 커버리지: 누적 산정에서 제외된(전 단계 단가 미비) 수량 — 0원 흡수 금지의 가시화.
    totalUnpricedQty, totalOwnUnpricedQty,
    completedStockAmount, completedUnpricedQty,
    distinctWan: wanSeen.size, wanFull3Stage: full3, wanPartialStage: partial, wanNoStage: none,
  };

  // 파워셀 커버리지.
  const pcSet = new Set(); const wanWithPc = new Set(); const wanAll = new Set();
  for (const c of cells) { wanAll.add(c.wanSeq); if (c.powerCell) { pcSet.add(c.powerCell.pcNo); wanWithPc.add(c.wanSeq); } }
  const powerCellCoverage = { distinctPowerCells: pcSet.size, wanWithPowerCell: wanWithPc.size, totalWan: wanAll.size };

  return {
    cells, summary, completed, completedSummary, allWan, rowCounts, fossilReport,
    disusedWipReport, // [2026-07-03] 외주 불용창고(미성/신진) 재공 실물 — 정보성(대기 미가산)
    warehouseActual,  // [2026-07-03] 열처리/연삭 창고실물 대조 {257:{physicalQty,matchQty,matchPct,byWh},258:{...}}
    negativeReport, reconciliation, revisionSeparation, kijongCoverage, amountCoverage, powerCellCoverage,
  };
}

/**
 * 셀 드릴다운 — 생산계획번호 단위. 가공/열처리/연삭은 매트릭스 셀과 동일 원천(plan-chain)이라 Σ==셀.
 *   행 = per-PlanNo {생산계획번호, 품번, 외주처, 이전공정입고, 이공정입고, 진행대기, 외주단가, 금액}.
 * 완성재고(완성) = ATT 제품자재창고 실재고 품목 행(품번/품명/규격/수량/창고). (기존 유지.)
 * [2026-07-03 R2/R3] includeFossil 은 매트릭스와 동일 게이트 — 기본(false) 시 기록잔재 lot 행 제외.
 *   셀==Σ드릴다운 불변식이 두 토글 상태 모두에서 성립하려면 matrix 와 같은 값으로 호출해야 한다.
 * @param {import('mssql').ConnectionPool} pool
 * @param {{companySeq?: number, model?: string, part?: string, wanNo?: string, proc: number|string, noCache?: boolean, includeFossil?: boolean}} opts
 *   noCache=true 시 서버 캐시(TTL) 우회 실 조회 — 검증/디버깅용.
 * @returns {Promise<{rows: Array}>}
 */
export async function queryTrace(pool, opts = {}) {
  const companySeq = opts.companySeq ?? 1;
  const model = opts.model || '';
  const part = opts.part || '';
  const wanNo = (opts.wanNo || '').trim();
  const noCache = !!opts.noCache;
  const includeFossil = !!opts.includeFossil;

  if (String(opts.proc) === COMPLETED_PROC) {
    return queryCompletedTrace(pool, companySeq, model, part, wanNo, noCache);
  }
  const proc = foldProc(Number(opts.proc));
  const asOf = asOfToday(); // 단가 폴백 refDate — queryMatrix 와 동일 규칙 (C4/C6)

  // [M5] wanNo 없는 호출은 셀 표시 기종(대표 파워셀 기종 우선)으로 매칭해야 하므로 pcMap 필요.
  const needPc = !wanNo && !!model;
  // [2026-07-03 창고실물] 열처리/연삭 행에만 이전공정품번 실재고 컬럼 — 가공(256)은 창고 매핑 없음.
  const needStage = proc === 257 || proc === 258;
  // [RC8b] 연삭(258)은 하류완결 분리 게이트가 lot 집합을 바꾸므로 증거팩 필요 (매트릭스와 동일 게이트).
  const needEvidence = proc === 258;
  const [{ plans }, wcMap, priceMap, pcMap, stageWh, dsEvidence] = await Promise.all([
    fetchPlanProcRows(pool, companySeq, noCache),
    fetchWorkCenterMap(pool, companySeq, noCache),
    fetchPriceMap(pool, companySeq, noCache),
    needPc ? fetchPowerCellMap(pool, companySeq, noCache) : Promise.resolve(null),
    needStage ? fetchStageWhStock(pool, companySeq, noCache) : Promise.resolve(null),
    needEvidence ? fetchDownstreamEvidence(pool, companySeq, noCache) : Promise.resolve(null),
  ]);
  // 연삭품번별 per-unit 상류단가 — 매트릭스(queryMatrix)와 동일 맵(단일 단가경로, C4).
  const unitByWan = buildRawUnitByWan(plans, wcMap, priceMap, asOf);
  // [RC8b] 하류완결 분리 lot 집합 — queryMatrix 와 동일 함수·동일 캐시 스냅샷(동일 결과).
  const downstreamMap = proc === 258 ? buildDownstreamMap(plans, stageWh, dsEvidence) : null;
  // [C1] 실물 배분 맵 — 배분은 '품목 전역'이므로 필터된 행이 아닌 전 plans 에 대해 산출 (셀과 동일).
  const backedMap = needStage
    ? computeBackedMapForProc(plans, proc, includeFossil,
      stageWh && stageWh[proc] ? stageWh[proc].byItem : new Map(), downstreamMap)
    : null;

  const rows = [];
  for (const p of plans.values()) {
    // 연삭품번(리비전) 필터: wanNo 지정 시 그 품번만 = 유일 행 키.
    if (wanNo && (p.wanNo || '').toUpperCase() !== wanNo.toUpperCase()) continue;
    const meta = {
      model: resolveKijong({ clsKijong: p.clsKijong, wanNo: p.wanNo }),
      part: classifyPart(p.wanName) !== '기타' ? classifyPart(p.wanName) : classifyPart(p.wanNo),
    };
    if (!wanNo && model) {
      // [M5] 셀 표시 기종과 동일 소스: 대표 파워셀 기종 우선, 없으면 마스터 기종(resolveKijong).
      //   matrix cells[].model 과 동일 규칙 — model+part 호출형의 과소 반환(계약 파괴) 해소.
      const rep = pcMap ? pcMap.get(Number(p.wanSeq)) : null;
      const displayModel = rep && rep.kijong ? rep.kijong : meta.model;
      if (displayModel !== model) continue;
    }
    if (part && meta.part !== part) continue;
    // [R2/R3/RC8b] 기록잔재 게이트 — 매트릭스 셀과 동일 (Σ==셀 불변식, 두 토글 상태 공통).
    //   downstream(RC8b)은 연삭(258) 행만 해당 — 같은 lot 의 가공/열처리 행은 잔존.
    const lotKey = p.wanSeq + '|' + p.prodPlanNo;
    const fossilReason = classifyFossil(p)
      || (proc === 258 && downstreamMap && downstreamMap.has(lotKey) ? 'downstream' : null);
    if (fossilReason && !includeFossil) continue;
    const res = computePending(p);
    // [M2] in-flight 필터 제거 — 매트릭스 셀과 동일 스코프(전 플랜). Σ==셀 유지.
    const q = res.pending[proc];
    if (q <= 0) continue; // 진행대기 0 행은 미표시(Σ 유지)
    const bp = p.byProc.get(proc) || {};
    const wc = bp.workCenterSeq != null ? wcMap.get(bp.workCenterSeq) : null;
    const custSeq = wc ? wc.custSeq : null;
    const price = priceFor(priceMap, custSeq, bp.goodItemSeq != null ? Number(bp.goodItemSeq) : null, proc, bp.workDate || '', asOf);
    // 누적 단가/금액: 매트릭스 byPlan 과 동일 함수(cumForRow) — 전 단계 단가 완비 행만 산정 (C4/C5).
    const unit = unitByWan.get(p.wanSeq) || {};
    const rc = cumForRow(proc, q, price, unit);
    // [2026-07-03 사용자 요청] 이전 공정품번 (생산계획 체인에서 조회) — 창고 실물 조회 키.
    //   열처리(257) 행 → 가공(256; 266 폴드 포함) 산출품번. 연삭(258) 행 → 열처리(257) 산출품번,
    //   257 WO 없으면(266 번들/부분공정) 가공(256) 산출품번 폴백. 가공(256) 행은 이전공정(소재) 미추적 → null.
    //   (prevBpOf — 매트릭스 screenByItem/배분과 단일 원천.)
    const prevBp = prevBpOf(p, proc);
    // [2026-07-03 창고실물] 이전공정품번의 외주창고(STAGE_WH — 열처리=미성 계열/연삭=신진·지큐 계열, 불용 포함)
    //   현재 실재고. 0 인데 진행대기>0 이면 이 공정 실적(입고) 미기록 후보 (실물0 배지 — MISUNG_BRIDGE B1).
    const prevSeq = prevBp && prevBp.goodItemSeq != null ? Number(prevBp.goodItemSeq) : null;
    const prevItemStock = stageWh && stageWh[proc] && prevSeq != null
      ? num(stageWh[proc].byItem.get(prevSeq))
      : null;
    // [C1] 실증/기록만 — 매트릭스와 동일 배분 맵 lookup (Σ backed == 셀 backedQty).
    let backedQty = null, paperQty = null;
    if (backedMap) {
      const b = backedMap.get(lotKey);
      backedQty = b == null ? 0 : b;
      paperQty = q - backedQty;
    }
    rows.push({
      kind: 'plan',
      prodPlanNo: p.prodPlanNo,
      // [STAGE B] 공정품번/품명 = 그 공정 산출품목(가공=XP-AB 가공품, 열처리=열처리품, 연삭=연삭품번).
      itemNo: bp.procItemNo || p.wanNo,
      itemName: bp.procItemName || p.wanName,
      prevItemNo: prevBp ? (prevBp.procItemNo || null) : null,   // 이전 공정품번 (창고 조회 키)
      prevItemName: prevBp ? (prevBp.procItemName || null) : null,
      prevItemStock,                                             // 이전공정품번 외주창고 실재고 (256 행은 null)
      wanNo: p.wanNo, // 연삭품번(행 그룹 칩 컨텍스트)
      vendorName: wc ? (wc.custName || wc.workCenterName || '') : '',
      prevIn: res.prevIn[proc],
      thisIn: res.thisIn[proc],
      pendingQty: q,
      // [C1] 실증(실물 배분)/기록만 — 열처리/연삭 행만 (가공 행 null). backed+paper == pendingQty.
      backedQty,
      paperQty,
      unitPrice: price != null ? price : null,
      amount: price != null ? q * price : null,
      cumUnitPrice: rc.cumUnitPrice,
      cumAmount: rc.cumAmount, // 전 단계 단가 미비 행은 null (0원 블렌드 금지 — 미가격 명시)
      // [R2/R3/RC8b] 기록잔재 플래그 — includeFossil=true 로 포함된 잔재 행에만 truthy (배지용).
      isFossil: !!fossilReason,
      fossilReason: fossilReason || null,
      // [C1/RC8b] lot 최종활동일 — '실물부족' 배지(현행 2025~ lot) 판단용.
      lastTouch: p.stats ? String(p.stats.lastTouch || '') : '',
      workDate: bp.workDate || '',
      proc,
      procName: PROC_MAP[proc] || String(proc),
      prevLabel: PREV_PROC_LABEL[proc],
      thisLabel: THIS_PROC_LABEL[proc],
    });
  }
  rows.sort((a, b) => b.pendingQty - a.pendingQty || String(b.prodPlanNo).localeCompare(String(a.prodPlanNo)));
  return { rows };
}

/** 완성재고 드릴다운: ATT 제품자재창고 실재고 품목 행 (+재고금액 = 수량×누적단가, 매트릭스와 동일 리졸버). */
async function queryCompletedTrace(pool, companySeq, model, part, wanNo, noCache = false) {
  const asOf = asOfToday();
  const needPc = !wanNo && !!model; // [M5] 셀 표시 기종 매칭용
  const [{ plans }, completedRows, wcMap, priceMap, pcMap] = await Promise.all([
    fetchPlanProcRows(pool, companySeq, noCache),
    fetchCompletedRows(pool, companySeq, noCache),
    fetchWorkCenterMap(pool, companySeq, noCache),
    fetchPriceMap(pool, companySeq, noCache),
    needPc ? fetchPowerCellMap(pool, companySeq, noCache) : Promise.resolve(null),
  ]);
  // [STAGE B] 재고금액 = 수량 × (가공+열처리+연삭 대표단가 합) — queryMatrix 완성재고와 동일 단가경로.
  const unitByWan = buildRawUnitByWan(plans, wcMap, priceMap, asOf);
  // wanSeq → 기종 (진행대기 계획 메타).
  const kijongBySeq = new Map();
  for (const p of plans.values()) {
    if (!kijongBySeq.has(p.wanSeq)) kijongBySeq.set(p.wanSeq, resolveKijong({ clsKijong: p.clsKijong, wanNo: p.wanNo }));
  }
  const rows = [];
  for (const b of completedRows) {
    const rowPart = classifyPart(b.itemName) !== '기타' ? classifyPart(b.itemName) : classifyPart(b.itemNo);
    if (part && rowPart !== part) continue;
    // [M6] 기종 = 계획 메타 → 품목 마스터(clsKijong) → 품번접두 폴백 순.
    const planKijong = kijongBySeq.get(b.itemSeq) || null;
    const masterKijong = b.clsKijong || resolveModelFromItemNo(b.itemNo) || '미상';
    const rowModel = planKijong || masterKijong;
    if (wanNo && (b.itemNo || '').toUpperCase() !== wanNo.toUpperCase()) continue;
    if (!wanNo && model) {
      // [M5] 매트릭스 완성행 표시 기종과 동일 규칙: 계획메타 有 → 파워셀 기종 우선, 無 → 마스터 기종.
      const rep = pcMap ? pcMap.get(b.itemSeq) : null;
      const displayModel = planKijong ? (rep && rep.kijong ? rep.kijong : planKijong) : masterKijong;
      if (displayModel !== model) continue;
    }
    const u = unitByWan.get(b.itemSeq) || {};
    const fully = u[256] != null && u[257] != null && u[258] != null;
    const stockUnitPrice = fully ? u[256] + u[257] + u[258] : null;
    rows.push({
      kind: 'warehouse',
      itemNo: b.itemNo,
      itemName: b.itemName,
      spec: b.spec || '',
      qty: num(b.completed),
      pendingQty: num(b.completed),
      stockUnitPrice,                                            // 누적단가(가공+열처리+연삭), 미비 시 null
      stockAmount: fully ? num(b.completed) * stockUnitPrice : null, // 재고금액 — 미가격이면 null(0원 흡수 금지)
      whName: b.whName || 'ATT제품자재창고',
      prodPlanNo: b.prodPlanNo || null,
      model: rowModel,
      wanNo: b.itemNo,
      part: rowPart,
      proc: COMPLETED_PROC,
      procName: '완성재고',
    });
  }
  rows.sort((a, b) => b.qty - a.qty);
  return { rows };
}
