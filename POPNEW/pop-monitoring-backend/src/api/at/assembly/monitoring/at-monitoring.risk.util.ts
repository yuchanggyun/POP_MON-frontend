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

export interface AtPlanDeliveryRisk {
  /** null = 리스크 산정 제외 (완료행) */
  level: AtDeliveryRiskLevel | null;
  /** 계획일(ProdPlanNo 'AT'+yyyymmdd) 기준 경과일 — 파싱 불가/미래는 0 */
  elapsedDays: number;
  doneSteps: number;
  totalSteps: number;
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
}): AtPlanDeliveryRisk {
  const elapsedDays = elapsedDaysFromPlanNo(input.prodPlanNo, input.todayYmd);
  const base = {
    elapsedDays,
    doneSteps: input.doneSteps,
    totalSteps: input.totalSteps,
  };

  const stepsAllDone =
    input.totalSteps > 0 && input.doneSteps === input.totalSteps;
  if (stepsAllDone || DONE_PLAN_STATUSES.has(input.workStatusName)) {
    return { ...base, level: null };
  }

  const actual = input.totalSteps > 0 ? input.doneSteps / input.totalSteps : 0;
  const expected = Math.min(1, elapsedDays / DELIVERY_THRESHOLD_DAYS);
  const overdue = elapsedDays >= DELIVERY_THRESHOLD_DAYS;

  if (overdue && actual < DELIVERY_RISK_PROGRESS_LT) {
    return { ...base, level: 'risk' };
  }
  if (overdue || expected - actual >= DELIVERY_WARN_LAG) {
    return { ...base, level: 'warn' };
  }
  return { ...base, level: 'ok' };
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
};

/** plans[] 행별 리스크 — 스텝은 (prodPlanSeq, procLocSeq) 일치 procs[] (plans.ts 뷰와 동일 결합) */
export function buildDeliveryRiskByPlan(
  plans: readonly PlanLike[],
  procs: readonly ProcLike[],
  todayYmd: string,
): Map<string, AtPlanDeliveryRisk> {
  const stepCounts = new Map<string, { done: number; total: number }>();
  for (const proc of procs) {
    const key = deliveryPlanKey(proc.prodPlanSeq, proc.procLocSeq);
    const entry = stepCounts.get(key) ?? { done: 0, total: 0 };
    entry.total++;
    if (DONE_STEP_STATUSES.has(proc.workStatusName)) entry.done++;
    stepCounts.set(key, entry);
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
