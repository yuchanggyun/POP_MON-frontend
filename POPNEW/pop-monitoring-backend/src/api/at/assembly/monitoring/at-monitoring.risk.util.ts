/**
 * 생산 납기 지연 예측 — 규칙 v1 (주간계획 (8), 2026-07-13).
 *
 * 실측 기준선 (.206, FactUnit=4 비활성 플랜 361건, 계획일→마지막 작업활동일):
 * 중앙값 7일 · P80 14일 · P90 18일. 기준선 T=P90=18일.
 *
 * 2차원 규칙 (경과 × 스텝진행률) — 단일 lag 지표는 배치 계획 관행상
 * 경계값에 수십 행이 몰려 >/≥ 하나로 위험 21↔155가 출렁였다(실측).
 *   위험: elapsed ≥ T && actual < 0.5   (기준선 넘겼는데 절반도 못 함)
 *   주의: elapsed ≥ T && actual < 1     (기준선 초과, 진행 중)
 *         또는 expected−actual ≥ 0.25   (기대 진행률보다 25%p+ 뒤처짐)
 *   정상: 그 외
 *   제외(null): 스텝 전량완료 또는 플랜상태 전체완료/완료
 * (설계: docs/superpowers/specs/2026-07-13-at-plans-delivery-risk-design.md)
 */

export const DELIVERY_BASELINE_DAYS = {
  median: 7,
  p80: 14,
  p90: 18,
  sampleN: 361,
} as const;

/** 기대 완주선 (P90) */
export const DELIVERY_THRESHOLD_DAYS = 18;
/** 주의 승격 lag (기대 진행률 대비 뒤처짐 비율) */
export const DELIVERY_WARN_LAG = 0.25;
/** 위험 승격 진행률 상한 (기준선 초과 시) */
export const DELIVERY_RISK_PROGRESS_LT = 0.5;

const DONE_STEP_STATUSES = new Set(['전체완료', '완료']);
const DONE_PLAN_STATUSES = new Set(['전체완료', '완료']);

export type AtDeliveryRiskLevel = 'risk' | 'warn' | 'ok';

/**
 * 표준공수 일환산 배수 (v2, 2026-07-15 실측):
 * AT 완주 444로트 실제소요일 / 표준공수 일환산(8h/일) 평균 = 0.70.
 * 표준공수(순수 작업시간)를 캘린더 기대일로 환산할 때 곱한다.
 * (조사: docs/superpowers/specs/2026-07-15-pop-data-reliability-investigation.md)
 */
export const STD_ACTUAL_RATIO = 0.7;
const MINUTES_PER_DAY = 480; // 8h

/** 우선순위 레벨 가중 (같은 레벨 내에서는 경과일·로트수량으로 순위) */
const PRIORITY_LEVEL_BASE: Record<AtDeliveryRiskLevel, number> = {
  risk: 2000,
  warn: 1000,
  ok: 0,
};
/** 로트수량 가중 캡 — 극단 로트(예: 350대)의 점수 폭주 방지 */
const LOT_QTY_CAP = 100;
const LOT_QTY_WEIGHT = 5;

export interface AtPlanDeliveryRisk {
  /** null = 리스크 산정 제외 (완료행) */
  level: AtDeliveryRiskLevel | null;
  /** 계획일(ProdPlanNo 'AT'+yyyymmdd) 기준 경과일 — 파싱 불가/미래는 0 */
  elapsedDays: number;
  doneSteps: number;
  totalSteps: number;
  /** 로트수량 (계획 대수) — v1 호출/미주입 시 0 */
  lotQty: number;
  /** 표준공수 기반 기대 소요일 (표준공수합×0.70/8h) — 미등록 시 null */
  stdExpectedDays: number | null;
  /** 경과일 / 표준 기대일 = 표준 대비 배수 — 기대일 없으면 null */
  stdRatio: number | null;
  /** 조치 우선순위 점수 (레벨 우선 + 경과 + 로트수량 가중) */
  priorityScore: number;
}

/** 표준공수(분)→기대 소요일 (배수 0.70·8h/일). 0/음수/null은 null */
export function stdExpectedDaysFromMinutes(
  stdMinutes: number | null | undefined,
): number | null {
  if (stdMinutes == null || stdMinutes <= 0) return null;
  return (stdMinutes / MINUTES_PER_DAY) * STD_ACTUAL_RATIO;
}

/** 경과일 / 표준 기대일 = 표준 대비 배수 (소수 1자리). 기대일 없거나 0이면 null */
export function stdRatioOf(
  elapsedDays: number,
  stdExpectedDays: number | null | undefined,
): number | null {
  if (stdExpectedDays == null || stdExpectedDays <= 0) return null;
  return Math.round((elapsedDays / stdExpectedDays) * 10) / 10;
}

/** 조치 우선순위 점수 — 레벨 우선, 같은 레벨 내 경과일·로트수량(캡) 가중. 제외(null)는 0 */
export function deliveryPriorityScore(
  level: AtDeliveryRiskLevel | null,
  elapsedDays: number,
  lotQty: number,
): number {
  if (level === null) return 0;
  return (
    PRIORITY_LEVEL_BASE[level] +
    Math.max(0, elapsedDays) +
    Math.min(Math.max(0, lotQty), LOT_QTY_CAP) * LOT_QTY_WEIGHT
  );
}

const parseYmd = (ymd: string): Date | null => {
  if (!/^\d{8}$/.test(ymd)) return null;
  return new Date(
    Number(ymd.slice(0, 4)),
    Number(ymd.slice(4, 6)) - 1,
    Number(ymd.slice(6, 8)),
  );
};

/** ProdPlanNo('AT'+yyyymmdd+seq) → todayYmd 기준 경과일. 비정형/미래는 0 */
export function elapsedDaysFromPlanNo(
  prodPlanNo: string,
  todayYmd: string,
): number {
  const planDate = parseYmd(prodPlanNo.slice(2, 10));
  const today = parseYmd(todayYmd);
  if (!planDate || !today) return 0;
  return Math.max(
    0,
    Math.round((today.getTime() - planDate.getTime()) / 86_400_000),
  );
}

export function computeDeliveryRisk(input: {
  prodPlanNo: string;
  workStatusName: string;
  doneSteps: number;
  totalSteps: number;
  todayYmd: string;
  /** v2: 로트수량 (계획 대수) — 우선순위 가중. 미주입 0 */
  lotQty?: number;
  /** v2: 로트 전공정 표준공수 합(분) — 표준 대비 배수 산출. 미주입/미등록 → stdRatio null */
  stdExpectedMinutes?: number | null;
}): AtPlanDeliveryRisk {
  const elapsedDays = elapsedDaysFromPlanNo(input.prodPlanNo, input.todayYmd);
  const lotQty = input.lotQty ?? 0;
  const stdExpectedDays = stdExpectedDaysFromMinutes(input.stdExpectedMinutes);
  const base = {
    elapsedDays,
    doneSteps: input.doneSteps,
    totalSteps: input.totalSteps,
    lotQty,
    stdExpectedDays,
    stdRatio: stdRatioOf(elapsedDays, stdExpectedDays),
  };

  // v1 판정(level) 불변 — v2는 표현 필드만 추가 (사용자 선택 A안, 2026-07-15)
  const level = deliveryLevel(input);
  return {
    ...base,
    level,
    priorityScore: deliveryPriorityScore(level, elapsedDays, lotQty),
  };
}

/** v1 판정 로직 (불변) — 경과 × 진행률 2차원 */
function deliveryLevel(input: {
  prodPlanNo: string;
  workStatusName: string;
  doneSteps: number;
  totalSteps: number;
  todayYmd: string;
}): AtDeliveryRiskLevel | null {
  const stepsAllDone =
    input.totalSteps > 0 && input.doneSteps === input.totalSteps;
  if (stepsAllDone || DONE_PLAN_STATUSES.has(input.workStatusName)) {
    return null;
  }
  const elapsedDays = elapsedDaysFromPlanNo(input.prodPlanNo, input.todayYmd);
  const actual = input.totalSteps > 0 ? input.doneSteps / input.totalSteps : 0;
  const expected = Math.min(1, elapsedDays / DELIVERY_THRESHOLD_DAYS);
  const overdue = elapsedDays >= DELIVERY_THRESHOLD_DAYS;

  if (overdue && actual < DELIVERY_RISK_PROGRESS_LT) return 'risk';
  if (overdue || expected - actual >= DELIVERY_WARN_LAG) return 'warn';
  return 'ok';
}

export const deliveryPlanKey = (
  prodPlanSeq: number,
  procLocSeq: number,
): string => `${prodPlanSeq}:${procLocSeq}`;

type PlanLike = {
  prodPlanSeq: number;
  procLocSeq: number;
  prodPlanNo: string;
  workStatusName: string;
};

type ProcLike = {
  prodPlanSeq: number;
  procLocSeq: number;
  workStatusName: string;
  /** v2 표준공수 매핑용 (선택) */
  procTypeSeq?: number | null;
  procSeq?: number | null;
};

/** v2 주입: 로트수량(prodPlanSeq→계획대수) + 공정 표준공수('{procTypeSeq}:{procSeq}'→분) */
export interface DeliveryRiskContext {
  lotQtyByPlanSeq?: ReadonlyMap<number, number>;
  stdMinutesByProc?: ReadonlyMap<string, number>;
}

const procStdKey = (
  procTypeSeq: number | null | undefined,
  procSeq: number | null | undefined,
): string => `${procTypeSeq ?? ''}:${procSeq ?? ''}`;

/** plans[] 행별 리스크 — 스텝은 (prodPlanSeq, procLocSeq) 일치 procs[] (plans.ts 뷰와 동일 결합) */
export function buildDeliveryRiskByPlan(
  plans: readonly PlanLike[],
  procs: readonly ProcLike[],
  todayYmd: string,
  ctx: DeliveryRiskContext = {},
): Map<string, AtPlanDeliveryRisk> {
  const stepCounts = new Map<string, { done: number; total: number }>();
  // 로트(plan×loc)별 표준공수 합(분) — 동일 스텝 결합키로 집계
  const stdMinByGroup = new Map<string, number>();
  for (const proc of procs) {
    const key = deliveryPlanKey(proc.prodPlanSeq, proc.procLocSeq);
    const entry = stepCounts.get(key) ?? { done: 0, total: 0 };
    entry.total++;
    if (DONE_STEP_STATUSES.has(proc.workStatusName)) entry.done++;
    stepCounts.set(key, entry);

    const std = ctx.stdMinutesByProc?.get(
      procStdKey(proc.procTypeSeq, proc.procSeq),
    );
    if (std && std > 0) {
      stdMinByGroup.set(key, (stdMinByGroup.get(key) ?? 0) + std);
    }
  }

  const byPlan = new Map<string, AtPlanDeliveryRisk>();
  for (const plan of plans) {
    const key = deliveryPlanKey(plan.prodPlanSeq, plan.procLocSeq);
    const steps = stepCounts.get(key) ?? { done: 0, total: 0 };
    byPlan.set(
      key,
      computeDeliveryRisk({
        prodPlanNo: plan.prodPlanNo,
        workStatusName: plan.workStatusName,
        doneSteps: steps.done,
        totalSteps: steps.total,
        todayYmd,
        lotQty: ctx.lotQtyByPlanSeq?.get(plan.prodPlanSeq) ?? 0,
        stdExpectedMinutes: stdMinByGroup.get(key) ?? null,
      }),
    );
  }
  return byPlan;
}

export interface AtDeliveryRiskCounts {
  risk: number;
  warn: number;
  ok: number;
  excluded: number;
}

export function summarizeDeliveryRisk(
  risks: readonly AtPlanDeliveryRisk[],
): AtDeliveryRiskCounts {
  const counts: AtDeliveryRiskCounts = { risk: 0, warn: 0, ok: 0, excluded: 0 };
  for (const r of risks) {
    if (r.level === null) counts.excluded++;
    else counts[r.level]++;
  }
  return counts;
}
