// app/(protected)/pop/proc-type-work/_lib/api.ts
// 백엔드 /api/pop/proc-type-work/* 호출 + zod 경계 검증

import { z } from "zod";

const factUnitSchema = z.object({
  factUnit: z.number(),
  factUnitName: z.string(),
});

const specSchema = z.object({
  specSeq: z.number(),
  specName: z.string(),
});

const modelSchema = z.object({
  modelSeq: z.number(),
  modelName: z.string(),
});

const summaryColumnSchema = z.object({
  colIdx: z.number(),
  groupTitle: z.string(),
  titleSeq: z.number(),
  subTitle: z.string(),
  kind: z.enum(["type", "hours"]),
});

const summaryRowSchema = z.object({
  rowIdx: z.number(),
  prodPlanSeq: z.number(),
  modelSeq: z.number(),
  modelName: z.string(),
  serialNo: z.string(),
  prodPlanNo: z.string(),
  totWorkTime: z.string(),
  cells: z.record(z.string(), z.string()),
});

const summarySchema = z.object({
  columns: z.array(summaryColumnSchema),
  rows: z.array(summaryRowSchema),
});

export type FactUnitRow = z.infer<typeof factUnitSchema>;
export type SpecRow = z.infer<typeof specSchema>;
export type ModelRow = z.infer<typeof modelSchema>;
export type SummaryColumn = z.infer<typeof summaryColumnSchema>;
export type SummaryRow = z.infer<typeof summaryRowSchema>;
export type SummaryResult = z.infer<typeof summarySchema>;

function apiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL || "";
}

async function getData<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  const response = await fetch(`${apiUrl()}${path}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body: unknown = await response.json();
  const parsed = z
    .object({ success: z.boolean(), data: schema })
    .parse(body);
  return parsed.data;
}

export const fetchFactUnits = (): Promise<FactUnitRow[]> =>
  getData("/api/pop/proc-type-work/fact-units", z.array(factUnitSchema));

export const fetchSpecs = (factUnit: number): Promise<SpecRow[]> =>
  getData(
    `/api/pop/proc-type-work/specs?factUnit=${factUnit}`,
    z.array(specSchema),
  );

export const fetchModels = (
  factUnit: number,
  specSeq: number,
): Promise<ModelRow[]> =>
  getData(
    `/api/pop/proc-type-work/models?factUnit=${factUnit}&specSeq=${specSeq}`,
    z.array(modelSchema),
  );

export const fetchSummary = (filters: {
  factUnit: number;
  specSeq: number;
  modelSeq: number;
  serialNo: string;
  yearMonth: string; // 'YYYYMM' 또는 '' (전체)
}): Promise<SummaryResult> => {
  const params = new URLSearchParams();
  if (filters.factUnit > 0) params.set("factUnit", String(filters.factUnit));
  if (filters.specSeq > 0) params.set("specSeq", String(filters.specSeq));
  if (filters.modelSeq > 0) params.set("modelSeq", String(filters.modelSeq));
  if (filters.serialNo.trim() !== "")
    params.set("serialNo", filters.serialNo.trim());
  if (filters.yearMonth !== "") params.set("yearMonth", filters.yearMonth);
  const qs = params.toString();
  return getData(
    `/api/pop/proc-type-work/summary${qs ? `?${qs}` : ""}`,
    summarySchema,
  );
};
