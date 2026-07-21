// app/(protected)/monit/overview/_lib/overviewApi.ts
// 종합 대시보드(주간계획 9·10) 데이터 — 기존 API 4종 조립 (신규 SQL 없음, 조회 전용).
// 원천: proc-error/dashboard · at proc-status(delivery) · speed/bottlenecks · speed/weekly-trend

import { z } from "zod";

const num = z.number();

export function apiUrl(apiBaseOverride: string | null): string {
  return apiBaseOverride || process.env.NEXT_PUBLIC_API_URL || "";
}

async function getData<T>(
  path: string,
  schema: z.ZodType<T>,
  apiBase: string | null,
): Promise<T> {
  const response = await fetch(`${apiUrl(apiBase)}${path}`, {
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body: unknown = await response.json();
  return z.object({ success: z.boolean(), data: schema }).parse(body).data;
}

/* ---- 공정이상 요약 (pop/proc-error) — 사용 필드만 loose 검증 ---- */
const procErrorRowSchema = z
  .object({
    procStopSeq: num,
    stopDate: z.string().nullable(),
    agingDays: num.nullable(),
    isClosed: z.boolean(),
    stopTypeName: z.string(),
    stopRemark: z.string(),
    factUnit: num,
    factUnitName: z.string(),
    modelName: z.string(),
    serialNo: z.string(),
    depts: z.array(z.unknown()),
  })
  .loose();
export type ProcErrorRow = z.infer<typeof procErrorRowSchema>;

const procErrorSchema = z
  .object({
    summary: z.object({
      total: num,
      open: num,
      receivedCnt: num,
      maxAgingDays: num.nullable(),
      lastStopDate: z.string().nullable(),
    }),
    byStopType: z.array(
      z.object({ stopType: num, name: z.string(), cnt: num, openCnt: num }),
    ),
    byDept: z.array(
      z.object({ deptSeq: num, deptName: z.string(), openCnt: num }).loose(),
    ),
    aging: z.array(z.object({ bucket: z.string(), cnt: num })),
    rows: z.array(procErrorRowSchema),
  })
  .loose();
export type ProcErrorSummary = z.infer<typeof procErrorSchema>;

export const fetchProcErrorSummary = (
  apiBase: string | null,
): Promise<ProcErrorSummary> =>
  getData("/api/pop/proc-error/dashboard", procErrorSchema, apiBase);

/* ---- AT 납기리스크 (at/assembly/proc-status → delivery) ---- */
const atDeliverySchema = z
  .object({
    delivery: z
      .object({
        thresholdDays: num,
        riskCounts: z.object({
          risk: num,
          warn: num,
          ok: num,
          excluded: num,
        }),
      })
      .optional(),
    carryover: z.object({ fossilPlanCount: num }).loose().optional(),
  })
  .loose();
export type AtDelivery = z.infer<typeof atDeliverySchema>;

export const fetchAtDelivery = (apiBase: string | null): Promise<AtDelivery> =>
  getData("/api/at/assembly/proc-status?factUnit=4", atDeliverySchema, apiBase);

/* ---- 병목 랭킹 (pop/speed) ---- */
const bottleneckSchema = z.object({
  procTypeSeq: num,
  procTypeName: z.string(),
  avgWorkingDays: num,
  maxWorkingDays: num,
  waitingCount: num,
  inProgressCount: num,
  completedCount: num,
  totalCount: num,
});
export type BottleneckRow = z.infer<typeof bottleneckSchema>;

export const fetchBottlenecks = (
  factUnit: number,
  apiBase: string | null,
): Promise<BottleneckRow[]> =>
  getData(
    `/api/pop/speed/bottlenecks?factUnit=${factUnit}&days=30`,
    z.array(bottleneckSchema),
    apiBase,
  );

/* ---- 주간 소요일 추이 (pop/speed — (7)에서 미배치였던 API 첫 활용) ---- */
const weeklyTrendSchema = z.object({
  procTypeName: z.string(),
  weekNum: num,
  weekYear: num,
  weekStart: z.string(),
  avgWorkingDays: num,
  completedCount: num,
});
export type WeeklyTrendRow = z.infer<typeof weeklyTrendSchema>;

export const fetchWeeklyTrend = (
  factUnit: number,
  apiBase: string | null,
): Promise<WeeklyTrendRow[]> =>
  getData(
    `/api/pop/speed/weekly-trend?factUnit=${factUnit}`,
    z.array(weeklyTrendSchema),
    apiBase,
  );

/* ---- 호기(생산계획 로트) 진행 (pop/unit-progress) ---- */
const unitSchema = z
  .object({
    prodPlanSeq: num,
    prodPlanNo: z.string(),
    modelName: z.string(),
    serialNo: z.string(),
    planEndDate: z.string().nullable().optional(),
    recentWorkingDate: z.string().nullable().optional(),
    doneProcs: num,
    totalProcs: num,
    progressPct: num,
    // 납기 지연 예측 (2026-07-21 스펙, additive — 구백엔드 호환 optional)
    risk: z.enum(["높음", "보통", "위험", "판정불가"]).optional(),
  })
  .loose();
export type UnitRow = z.infer<typeof unitSchema>;

const unitsResponseSchema = z
  .object({ total: num, units: z.array(unitSchema) })
  .loose();

export const fetchUnits = async (
  factUnit: number,
  apiBase: string | null,
): Promise<UnitRow[]> =>
  (
    await getData(
      `/api/pop/unit-progress/units?factUnit=${factUnit}`,
      unitsResponseSchema,
      apiBase,
    )
  ).units;

/* ---- 완성 실적 (pop/speed/completed-lots, DailyWork 전공정완료 기반) ----
 * 완성확인(ChkInfo)이 CP 전용 관행이라 AT/특장은 이 지표로 완성을 표현한다.
 * (조사: docs/superpowers/specs/2026-07-15-pop-data-reliability-investigation.md §B) */
const completedLotsSchema = z
  .object({
    total: num,
    lots: z.array(
      z
        .object({
          prodPlanSeq: num,
          modelName: z.string(),
          serialNo: z.string(),
          completeDate: z.string(),
        })
        .loose(),
    ),
  })
  .loose();
export type CompletedLots = z.infer<typeof completedLotsSchema>;

export const fetchCompletedLots = (
  factUnit: number,
  apiBase: string | null,
): Promise<CompletedLots> =>
  getData(
    `/api/pop/speed/completed-lots?factUnit=${factUnit}&days=30`,
    completedLotsSchema,
    apiBase,
  );

/* ---- 파생 순수함수 ---- */

export const FACT_UNITS = [
  { value: 2, label: "CPT" },
  { value: 3, label: "특장" },
  { value: 4, label: "AT" },
] as const;

const parseYmd = (ymd: string): Date | null => {
  if (!/^\d{8}$/.test(ymd)) return null;
  return new Date(
    Number(ymd.slice(0, 4)),
    Number(ymd.slice(4, 6)) - 1,
    Number(ymd.slice(6, 8)),
  );
};

export function todayYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
}

export function ymdOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
}

export function daysBetween(fromYmd: string, toYmd: string): number {
  const from = parseYmd(fromYmd);
  const to = parseYmd(toYmd);
  if (!from || !to) return 0;
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

export type OverdueUnit = UnitRow & { line: string; overdueDays: number };

export type UnitDigest = {
  factUnit: number;
  label: string;
  totalUnits: number;
  /** 납기초과 = 진행률<100 & MPS 계획종료일(EndDate) < 오늘 — 초과일 내림차순·진행률 오름차순 */
  overdue: OverdueUnit[];
  /** 임박 = 오늘 ≤ 계획종료 ≤ +7일 & 미완 */
  dueSoon: UnitRow[];
  /** 최근 7일 내 작업활동 호기 */
  active7: number;
};

export function digestUnits(
  factUnit: number,
  label: string,
  units: UnitRow[],
  today: string,
): UnitDigest {
  const weekAhead = ymdOffset(7);
  const weekAgo = ymdOffset(-7);
  const incomplete = units.filter((u) => u.progressPct < 100);
  const overdue = incomplete
    .filter((u) => (u.planEndDate ?? "") !== "" && u.planEndDate! < today)
    .map((u) => ({ ...u, line: label, overdueDays: daysBetween(u.planEndDate!, today) }))
    .sort((a, b) => b.overdueDays - a.overdueDays || a.progressPct - b.progressPct);
  const dueSoon = incomplete.filter(
    (u) =>
      (u.planEndDate ?? "") !== "" &&
      u.planEndDate! >= today &&
      u.planEndDate! <= weekAhead,
  );
  const active7 = units.filter(
    (u) => (u.recentWorkingDate ?? "") >= weekAgo,
  ).length;
  return { factUnit, label, totalUnits: units.length, overdue, dueSoon, active7 };
}

/** 완성확인(ChkInfo) 미운영 라인 — completed-lots(전공정완료)가 유일 완성지표 */
export const COMPLETION_VIA_PROCESS = new Set([3, 4]);

/**
 * 사업부별 리드타임 P90 (2026-07-16 실측 — 90일 창 종료행 기준, n = CP 590 / 특장 102 / AT 788).
 * 구규칙은 전 사업부 공통 `>= 7일 || 대기 >= 3`이었는데 근거가 없었다:
 *  - 실측 P90이 CP 6 / AT 2 / 특장 77로 38배 차이 → 공통 임계는 AT를 놓치고 특장을 도배한다.
 *  - `대기 >= 3`은 미종결 화석(특장 미종결의 80.5%가 60일+ 무활동)에 걸려 상시 발화했다.
 *    화석은 이제 API에서 대기 카운트에 포함되지 않는다.
 * 재측정 시 이 표만 갱신한다. (근거: docs/superpowers/specs/2026-07-16-pop-speed-structure-probe.md)
 */
export const LEAD_P90_BY_FACT_UNIT: Record<number, number> = {
  2: 6, // CPT
  3: 77, // 특장
  4: 2, // AT
};
const DEFAULT_LEAD_P90 = 6;

/** 심각 = 그 사업부 상위 10%보다 느린 공정 (리드타임 P90 초과) */
export const isCriticalBottleneck = (
  b: BottleneckRow,
  factUnit: number,
): boolean =>
  b.avgWorkingDays >= (LEAD_P90_BY_FACT_UNIT[factUnit] ?? DEFAULT_LEAD_P90);

export type FactUnitDigest = {
  factUnit: number;
  label: string;
  inProgress: number;
  waiting: number;
  completed: number;
  criticalCount: number;
  top: BottleneckRow[];
};

export function digestBottlenecks(
  factUnit: number,
  label: string,
  rows: BottleneckRow[],
): FactUnitDigest {
  return {
    factUnit,
    label,
    inProgress: rows.reduce((s, b) => s + b.inProgressCount, 0),
    waiting: rows.reduce((s, b) => s + b.waitingCount, 0),
    completed: rows.reduce((s, b) => s + b.completedCount, 0),
    criticalCount: rows.filter((b) => isCriticalBottleneck(b, factUnit)).length,
    top: rows.slice(0, 3),
  };
}

/** 주간추이 → 주(yyyy-Www) 단위 완료량·가중평균 소요일 (전 공정 합산) */
export function weeklyTotals(
  rows: WeeklyTrendRow[],
): { weekKey: string; completed: number; avgDays: number }[] {
  const byWeek = new Map<string, { completed: number; daysSum: number }>();
  for (const r of rows) {
    const key = `${r.weekYear}-W${String(r.weekNum).padStart(2, "0")}`;
    const entry = byWeek.get(key) ?? { completed: 0, daysSum: 0 };
    entry.completed += r.completedCount;
    entry.daysSum += r.avgWorkingDays * r.completedCount;
    byWeek.set(key, entry);
  }
  return [...byWeek.entries()]
    .map(([weekKey, v]) => ({
      weekKey,
      completed: v.completed,
      avgDays: v.completed ? Math.round((v.daysSum / v.completed) * 10) / 10 : 0,
    }))
    .sort((a, b) => a.weekKey.localeCompare(b.weekKey));
}
