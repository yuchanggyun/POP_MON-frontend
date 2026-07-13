// app/(protected)/monit/hed/_lib/hedApi.ts
import { z } from "zod";
import type { BuKey, HedDashboard } from "./types";

/** 백엔드 ResponseInterceptor 표준 응답 {success, data} 경계 검증 */
const kpiSchema = z.object({
  targetUnits: z.number(),
  shippedUnits: z.number(),
  achieveRate: z.number().nullable(),
  avgLeadDays: z.number().nullable(),
  completionRate: z.number().nullable(),
  procErrorCount: z.number(),
  cumulativeManDays: z.number(),
});
const trendSchema = z.object({
  month: z.number(),
  current: z.number(),
  previous: z.number(),
});
const worstSchema = z.object({
  modelSeq: z.number(),
  modelName: z.string(),
  units: z.number(),
  stdLeadDays: z.number().nullable(),
  actLeadDays: z.number().nullable(),
  achieveRate: z.number().nullable(),
});
const errSchema = z.object({
  stopType: z.number(),
  typeName: z.string(),
  cnt: z.number(),
  lossHours: z.number(),
  ratio: z.number().nullable(),
});
const dashboardSchema = z.object({
  bu: z.enum(["fe", "cp"]),
  factUnit: z.number(),
  year: z.number(),
  kpi: kpiSchema,
  trend: z.array(trendSchema).length(12),
  leadtimeWorst: z.array(worstSchema),
  procErrorTypes: z.array(errSchema),
});
const responseSchema = z.object({
  success: z.boolean(),
  data: dashboardSchema.nullable(),
});

export const fetchHedDashboard = async (
  bu: BuKey,
  year: number,
  apiBaseOverride: string | null,
): Promise<HedDashboard> => {
  // apiBaseOverride: ?apiBase= 진단용 (jegwan 관용구)
  const apiUrl = apiBaseOverride || process.env.NEXT_PUBLIC_API_URL || "";
  const response = await fetch(
    `${apiUrl}/api/hed/dashboard?bu=${bu}&year=${year}`,
    { cache: "no-store" },
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload: unknown = await response.json();
  const parsed = responseSchema.parse(payload);
  if (!parsed.success || !parsed.data) {
    throw new Error("API returned success=false");
  }
  return parsed.data;
};
