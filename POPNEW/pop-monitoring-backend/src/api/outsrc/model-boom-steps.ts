/**
 * 기종별 **붐 단수 마스터**.
 *
 * CP 붐제관 템플릿(TS75)은 기종을 가리지 않고 **6단 전부**를 전개한다 — 4단짜리 호기에도
 * 5·6단 공정이 만들어진다. 그래서 화면이 계획을 그대로 보여주면 있지도 않은 단이 보이고,
 * 진행률 분모도 부풀려진다. 이 표가 「그 기종이 실제로 몇 단인가」를 정한다.
 *
 * ★ **여기 있는 값은 「관측」이지 「대장」이 아니다.** 운영 실적에서
 *   `ProcTypeProcNo <= 6` 의 최댓값을 기종별로 집계한 것이다. 실적이 적은 기종은
 *   관측이 실제보다 작을 수 있으므로 **근거가 10행 미만이면 채택하지 않고**
 *   기본값({@link BOOM_STEP_DEFAULT})을 쓴다 — 없는 단을 감추는 것보다
 *   남는 단을 보여 주는 쪽이 안전하기 때문이다.
 *
 * ★ 최종 정본은 **현업이 관리 화면에서 확정한 단수**다. 마스터 테이블이 승인되면
 *   이 표는 「행이 없는 기종의 기본값」으로 물러난다.
 *
 * 측정: ERP-DB-MAIN / EVDM · 2026-09-07 14:55:20 · READ-ONLY
 * 검증쿼리: EVDM_TPDPOPVirtWorkOrder ⋈ VirtDailyWork ⋈ VirtPlanProc,
 *          MAX(ProcTypeProcNo<=6) GROUP BY ModelSeq
 */
export const MODEL_BOOM_STEPS: Readonly<Record<number, number>> = {
  20015359: 4, // 28ZX_붐제관 — 실적 40행에서 관측
  20015360: 4, // 30ZX_붐제관 — 실적 18행에서 관측
  20015362: 4, // CP20ZX_붐제관 — 실적 12행에서 관측
  20015363: 4, // CP26ZX_붐제관 — 실적 61행에서 관측
  20015382: 4, // CP28ZXN_붐제관 — 실적 21행에서 관측
  20015383: 4, // CP30ZXN_붐제관 — 실적 12행에서 관측
  20015384: 4, // CP37ZX_붐제관 — 실적 37행에서 관측
  20015364: 5, // CP37ZXJ_붐제관 — 실적 151행에서 관측
  20015385: 5, // CP38CX_붐제관 — 실적 51행에서 관측
  20015365: 5, // CP38RZ_붐제관 — 실적 381행에서 관측
  20015366: 5, // CP40CX_붐제관 — 실적 192행에서 관측
  20015367: 5, // CP42RZ1_붐제관 — 실적 841행에서 관측
  20015368: 5, // CP48CXN_붐제관 — 실적 208행에서 관측
  20015369: 5, // CP51RZ1_붐제관 — 실적 158행에서 관측
  20015371: 5, // CP56CXN_붐제관 — 실적 695행에서 관측
  20015372: 5, // CP56RZ1_붐제관 — 실적 102행에서 관측
  20015374: 6, // CP61RZ1_붐제관 — 실적 631행에서 관측
  20015375: 5, // CP63CS_붐제관 — 실적 31행에서 관측
  20015387: 6, // CP77CS_붐제관 — 실적 22행에서 관측
  20015388: 4, // ECP26ZXJ_붐제관 — 실적 55행에서 관측
  20015377: 4, // ECP37ZXM_붐제관 — 실적 50행에서 관측
  20015378: 5, // ECP42CXN_붐제관 — 실적 129행에서 관측
  20015379: 5, // ECP43CXM_붐제관 — 실적 132행에서 관측
  20015380: 5, // ECP43CXN_붐제관 — 실적 185행에서 관측
};

/* 근거가 모자라 채택하지 않은 기종 — 기본값으로 간다(현업 확정 대상) */
  // 20015381  60CS_붐제관 — 근거 부족(실적 1행, 관측 최대 5단) → 기본 6단
  // 20015361  65RZ_붐제관 — 근거 부족(실적 0행, 관측 최대 -단) → 기본 6단
  // 20015386  CP47CX_붐제관 — 근거 부족(실적 1행, 관측 최대 3단) → 기본 6단
  // 20015370  CP56CS_붐제관 — 근거 부족(실적 4행, 관측 최대 5단) → 기본 6단
  // 20015373  CP56RZ3_붐제관 — 근거 부족(실적 0행, 관측 최대 -단) → 기본 6단

/** 템플릿이 전개하는 최대 단 — 근거가 없을 때의 기본값이다 */
export const BOOM_STEP_DEFAULT = 6;

/** 단 번호의 상한. 이보다 큰 `ProcTypeProcNo` 는 단이 아니라 검사 공정이다 */
export const BOOM_MAX_STEP = 6;

/** 그 기종의 단수. 모르는 기종은 기본값 — 감추지 않는다 */
export function boomStepsOf(modelSeq: number | null | undefined): number {
  if (modelSeq === null || modelSeq === undefined) return BOOM_STEP_DEFAULT;
  return MODEL_BOOM_STEPS[modelSeq] ?? BOOM_STEP_DEFAULT;
}

/**
 * 이 공정을 그 기종에서 보여 줄 것인가.
 *
 * 단(1~6)은 기종 단수까지만. 검사 공정(7 이상)은 단이 아니므로 **항상 보인다** —
 * 구역마다 있고 없고가 다르다(제관·수용접에만 비파괴가 있다).
 */
export function isProcVisibleForModel(
  procTypeProcNo: number | null | undefined,
  steps: number,
): boolean {
  if (procTypeProcNo === null || procTypeProcNo === undefined) return true;
  if (procTypeProcNo > BOOM_MAX_STEP) return true;
  return procTypeProcNo <= steps;
}
