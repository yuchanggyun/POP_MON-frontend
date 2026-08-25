// app/(protected)/pop/daily-work-list/_lib/api.ts
// 백엔드 /api/pop/daily-work-list/* 호출 + zod 경계 검증
// 응답 봉투: 성공 {success:true,data}, 실패 {success:false,error:{code,message}} (GlobalExceptionFilter)
import { z } from "zod";

const factUnitSchema = z.object({
  factUnit: z.number(),
  factUnitName: z.string(),
});

const pivotColumnSchema = z.object({
  colIdx: z.number(),
  groupTitle: z.string(),
  titleSeq: z.number(),
  subTitle: z.string(),
  subTitleSeq: z.number(),
});

const pivotRowSchema = z.object({
  rowIdx: z.number(),
  modelSeq: z.number(),
  prodPlanSeq: z.number(),
  // 생산계획번호(_TPDMPSDailyProdPlan.ProdPlanNo) — 화면11 리뷰 픽스. 미매칭 시 백엔드가 빈 문자열로 채운다.
  prodPlanNo: z.string(),
  modelName: z.string(),
  serialNo: z.string(),
  cells: z.record(z.string(), z.string()),
});

const pivotResultSchema = z.object({
  columns: z.array(pivotColumnSchema),
  rows: z.array(pivotRowSchema),
});

export type FactUnitRow = z.infer<typeof factUnitSchema>;
export type PivotColumn = z.infer<typeof pivotColumnSchema>;
export type PivotRow = z.infer<typeof pivotRowSchema>;
export type PivotResult = z.infer<typeof pivotResultSchema>;

export interface TabFilters {
  factUnit: number;
  specSeq?: number;
  modelSeq?: number;
  serialNo?: string;
}

function apiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL || "";
}

function extractErrorMessage(body: unknown): string | undefined {
  if (!body || typeof body !== "object" || !("error" in body)) return undefined;
  const err = (body as { error?: unknown }).error;
  if (!err || typeof err !== "object" || !("message" in err)) return undefined;
  const msg = (err as { message?: unknown }).message;
  return typeof msg === "string" ? msg : undefined;
}

/** zod 실패는 조용히 0건이 되지 않도록 반드시 throw — Client가 배너로 표시 */
async function getData<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  const response = await fetch(`${apiUrl()}${path}`, { cache: "no-store" });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(extractErrorMessage(body) ?? `HTTP ${response.status}`);
  }
  const parsed = z
    .object({ success: z.boolean(), data: schema })
    .safeParse(body);
  if (!parsed.success) {
    throw new Error(`응답 형식 불일치: ${parsed.error.issues[0]?.path.join(".")}`);
  }
  return parsed.data.data;
}

function buildParams(filters: TabFilters): URLSearchParams {
  const params = new URLSearchParams();
  params.set("factUnit", String(filters.factUnit));
  if (filters.specSeq !== undefined && filters.specSeq > 0) {
    params.set("specSeq", String(filters.specSeq));
  }
  if (filters.modelSeq !== undefined && filters.modelSeq > 0) {
    params.set("modelSeq", String(filters.modelSeq));
  }
  if (filters.serialNo && filters.serialNo.trim() !== "") {
    params.set("serialNo", filters.serialNo.trim());
  }
  return params;
}

export const fetchFactUnits = (): Promise<FactUnitRow[]> =>
  getData("/api/pop/daily-work-list/fact-units", z.array(factUnitSchema));

export const fetchTab1 = (filters: TabFilters): Promise<PivotResult> =>
  getData(
    `/api/pop/daily-work-list/tab1?${buildParams(filters).toString()}`,
    pivotResultSchema,
  );

export const fetchTab2 = (filters: TabFilters): Promise<PivotResult> =>
  getData(
    `/api/pop/daily-work-list/tab2?${buildParams(filters).toString()}`,
    pivotResultSchema,
  );
