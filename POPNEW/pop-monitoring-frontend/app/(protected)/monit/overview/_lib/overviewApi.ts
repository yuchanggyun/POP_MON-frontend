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

/* ---- 파생 순수함수 ---- */

export const FACT_UNITS = [
  { value: 2, label: "CPT" },
  { value: 3, label: "특장" },
  { value: 4, label: "AT" },
] as const;

/** 구버전 speed 심각도 규칙과 동일 */
export const isCriticalBottleneck = (b: BottleneckRow): boolean =>
  b.avgWorkingDays >= 7 || b.waitingCount >= 3;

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
    criticalCount: rows.filter(isCriticalBottleneck).length,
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
