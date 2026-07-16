// app/(protected)/pop/lead-time/_lib/leadTimeApi.ts
// 제조리드타임 분석 API — GET /api/pop/lead-time (조회 전용, zod 경계 검증)
// 완성 정의 = 완성확인(ChkInfo) MAX(CompleteDate) — HED 준거 (speed _lib 관용구)

import { z } from "zod";

const num = z.number();

function apiUrl(apiBaseOverride: string | null): string {
  // ?apiBase= 진단용 오버라이드 (jegwan 관용구)
  return apiBaseOverride || process.env.NEXT_PUBLIC_API_URL || "";
}

const unitSchema = z.object({
  prodPlanSeq: num,
  serialNo: z.string(),
  modelSeq: num,
  modelName: z.string(),
  startDate: z.string(),
  completeDate: z.string(),
  completeYm: z.string(),
  actualDays: num,
  plannedDays: num.nullable(),
});
export type LeadTimeUnit = z.infer<typeof unitSchema>;

const modelSchema = z.object({
  modelSeq: num,
  modelName: z.string(),
  units: num,
  avgDays: num,
  medianDays: num,
  p90Days: num,
  maxDays: num,
  avgPlannedDays: num.nullable(),
  avgGapDays: num.nullable(),
});
export type LeadTimeModelSummary = z.infer<typeof modelSchema>;

const trendSchema = z.object({
  ym: z.string(),
  units: num,
  avgDays: num,
  medianDays: num,
});
export type LeadTimeTrendPoint = z.infer<typeof trendSchema>;

const analysisSchema = z.object({
  factUnit: num,
  months: num,
  fromYmd: z.string(),
  completionBasis: z.enum(['chkinfo', 'goodin']),
  completionBasisLabel: z.string(),
  completedUnits: num,
  excludedNegative: num,
  units: z.array(unitSchema),
  models: z.array(modelSchema),
  trend: z.array(trendSchema),
});
export type LeadTimeAnalysis = z.infer<typeof analysisSchema>;

export async function fetchLeadTimeAnalysis(
  params: { factUnit: number; months: number },
  apiBase: string | null,
): Promise<LeadTimeAnalysis> {
  const qs = new URLSearchParams({
    factUnit: String(params.factUnit),
    months: String(params.months),
  });
  const response = await fetch(
    `${apiUrl(apiBase)}/api/pop/lead-time?${qs.toString()}`,
    { cache: "no-store" },
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body: unknown = await response.json();
  return z
    .object({ success: z.boolean(), data: analysisSchema })
    .parse(body).data;
}
