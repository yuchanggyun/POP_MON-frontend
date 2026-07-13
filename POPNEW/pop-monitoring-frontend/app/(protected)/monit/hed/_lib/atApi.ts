import { z } from "zod";
import type { AtDashboard } from "./atTypes";

/** 백엔드 ResponseInterceptor 표준 응답 {success, data} 경계 검증 */
const kpiSchema = z.object({
  planQty: z.number(),
  doneQty: z.number(),
  achieveRate: z.number().nullable(),
  lotsTotal: z.number(),
  lotsDone: z.number(),
  lotsActive: z.number(),
  lotsWaiting: z.number(),
  avgLotLeadDays: z.number().nullable(),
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
  lots: z.number(),
  planDays: z.number().nullable(),
  actDays: z.number().nullable(),
  achieveRate: z.number().nullable(),
});

const delayedSchema = z.object({
  prodPlanSeq: z.number(),
  prodPlanNo: z.string(),
  modelName: z.string(),
  planQty: z.number(),
  doneQty: z.number(),
  progressRate: z.number().nullable(),
  delayDays: z.number(),
});

const dashboardSchema = z.object({
  bu: z.literal("at"),
  factUnit: z.number(),
  year: z.number(),
  kpi: kpiSchema,
  trend: z.array(trendSchema).length(12),
  leadtimeWorst: z.array(worstSchema),
  delayedLots: z.array(delayedSchema),
});

const responseSchema = z.object({
  success: z.boolean(),
  data: dashboardSchema.nullable(),
});

export const fetchAtDashboard = async (
  year: number,
  apiBaseOverride: string | null,
): Promise<AtDashboard> => {
  // apiBaseOverride: ?apiBase= 진단용 (hed/jegwan 관용구)
  const apiUrl = apiBaseOverride || process.env.NEXT_PUBLIC_API_URL || "";
  const response = await fetch(`${apiUrl}/api/hed/dashboard/at?year=${year}`, {
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload: unknown = await response.json();
  const parsed = responseSchema.parse(payload);
  if (!parsed.success || !parsed.data) {
    throw new Error("API returned success=false");
  }
  return parsed.data;
};
