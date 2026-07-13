// app/(protected)/pop/speed/_lib/speedApi.ts
// 생산속도 분석 API — GET /api/pop/speed/* (조회 전용, zod 경계 검증)
// 계획: docs/superpowers/plans/2026-07-13-pop-speed-analysis.md Task 6

import { z } from "zod";

const num = z.number();

export function apiUrl(apiBaseOverride: string | null): string {
  // ?apiBase= 진단용 오버라이드 (jegwan 관용구)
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
  const parsed = z
    .object({ success: z.boolean(), data: schema })
    .parse(body);
  return parsed.data;
}

const cycleTimeSchema = z.object({
  procTypeSeq: num,
  procTypeName: z.string(),
  avgHours: num,
  sampleN: num,
});
export type CycleTimeRow = z.infer<typeof cycleTimeSchema>;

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

const weeklyTrendSchema = z.object({
  procTypeName: z.string(),
  weekNum: num,
  weekYear: num,
  weekStart: z.string(),
  avgWorkingDays: num,
  completedCount: num,
});
export type WeeklyTrendRow = z.infer<typeof weeklyTrendSchema>;

const waitingDetailSchema = z.object({
  serialNo: z.string(),
  model: z.string(),
  status: z.enum(["inProgress", "waiting"]),
  workingStDate: z.string(),
  waitingDays: num,
});
export type WaitingDetailRow = z.infer<typeof waitingDetailSchema>;

const distributionSchema = z.object({ bucket: z.string(), count: num });
export type DistributionRow = z.infer<typeof distributionSchema>;

const processDetailSchema = z.object({
  waitingList: z.array(waitingDetailSchema),
  distribution: z.array(distributionSchema),
});
export type ProcessDetail = z.infer<typeof processDetailSchema>;

export const fetchCycleTimes = (
  params: { factUnit: number; days: number },
  apiBase: string | null,
): Promise<CycleTimeRow[]> =>
  getData(
    `/api/pop/speed/cycle-times?factUnit=${params.factUnit}&days=${params.days}`,
    z.array(cycleTimeSchema),
    apiBase,
  );

export const fetchBottlenecks = (
  params: { factUnit: number; days: number },
  apiBase: string | null,
): Promise<BottleneckRow[]> =>
  getData(
    `/api/pop/speed/bottlenecks?factUnit=${params.factUnit}&days=${params.days}`,
    z.array(bottleneckSchema),
    apiBase,
  );

export const fetchWeeklyTrend = (
  factUnit: number,
  apiBase: string | null,
): Promise<WeeklyTrendRow[]> =>
  getData(
    `/api/pop/speed/weekly-trend?factUnit=${factUnit}`,
    z.array(weeklyTrendSchema),
    apiBase,
  );

export const fetchProcessDetail = (
  params: { factUnit: number; procTypeSeq: number },
  apiBase: string | null,
): Promise<ProcessDetail> =>
  getData(
    `/api/pop/speed/process-detail?factUnit=${params.factUnit}&procTypeSeq=${params.procTypeSeq}`,
    processDetailSchema,
    apiBase,
  );
