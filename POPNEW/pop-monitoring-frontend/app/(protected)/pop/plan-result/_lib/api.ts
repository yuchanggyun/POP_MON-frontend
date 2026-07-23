// app/(protected)/pop/plan-result/_lib/api.ts
// 백엔드 /api/pop/plan-result/* 호출 + zod 경계 검증
import { z } from "zod";

// 브리프 C-1표 컬럼(camelCase). 날짜/시각류는 문자열.
export const rowSchema = z.object({
  prodPlanSeq: z.number(),
  prodPlanNo: z.string(),
  poPProcSeq: z.number(),
  modelName: z.string(),
  serialNo: z.string(),
  itemNo: z.string(),
  itemName: z.string(),
  templateSeq: z.number(),
  templateName: z.string(),
  templatProcNo: z.number(),
  templatToProcNo: z.number(),
  procTypeSeq: z.number(),
  procTypeName: z.string(),
  procTypeProcNo: z.number(),
  procTypeToProcNo: z.number(),
  procSeq: z.number(),
  procName: z.string(),
  stdWorkTime: z.number(),
  srtDate: z.string(),
  srtTime: z.string(),
  endDate: z.string(),
  endTime: z.string(),
  remark: z.string(),
  procLocSeq: z.number().nullable(),
  procLocName: z.string().nullable(),
});
export type Row = z.infer<typeof rowSchema>;
const rowsSchema = z.array(rowSchema);

// 브리프 C-2표 컬럼(camelCase). §6b 컬럼정의 부재로 캡션 없음 — 실렌더 여부 Task 7 판정 대기.
export const auxRowSchema = z.object({
  poPProcSeq: z.number().nullable(),
  prodPlanSeq: z.number(),
  prodPlanNo: z.string(),
  factUnit: z.number(),
  factUnitName: z.string(),
  itemSeq: z.number(),
  itemNo: z.string(),
  itemName: z.string(),
  prodQty: z.number(),
  srtDate: z.string(),
  endDate: z.string(),
  itemClassSeq: z.number(),
  itemClassMName: z.string(),
  modelSeq: z.number(),
  modelName: z.string(),
  serialNo: z.string(),
  templateSeq: z.number().nullable(),
  templateName: z.string().nullable(),
  procSrtDate: z.string(),
  shipDate: z.string().nullable(),
});
export type AuxRow = z.infer<typeof auxRowSchema>;
const auxRowsSchema = z.array(auxRowSchema);

export const factUnitSchema = z.object({
  factUnit: z.number(),
  factUnitName: z.string(),
});
export type FactUnit = z.infer<typeof factUnitSchema>;
const factUnitsSchema = z.array(factUnitSchema);

function apiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL || "";
}

async function getJson(path: string): Promise<unknown> {
  const response = await fetch(`${apiUrl()}${path}`, { cache: "no-store" });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as
      | { message?: string | string[] }
      | null;
    const msg = Array.isArray(body?.message)
      ? body.message.join(", ")
      : body?.message;
    throw new Error(msg || `HTTP ${response.status}`);
  }
  return response.json();
}

/** 생산사업장 콤보 — 코드헬프 60001 */
export async function fetchFactUnits(): Promise<FactUnit[]> {
  const parsed = factUnitsSchema.safeParse(
    await getJson(`/api/pop/plan-result/fact-units`),
  );
  if (!parsed.success) {
    throw new Error(`응답 형식 불일치: ${parsed.error.issues[0]?.path.join(".")}`);
  }
  return parsed.data;
}

/** zod 실패는 조용히 0건이 되지 않도록 반드시 throw — Client가 배너로 표시 */
export async function fetchRows(params: URLSearchParams): Promise<Row[]> {
  const parsed = rowsSchema.safeParse(
    await getJson(`/api/pop/plan-result/rows?${params.toString()}`),
  );
  if (!parsed.success) {
    throw new Error(`응답 형식 불일치: ${parsed.error.issues[0]?.path.join(".")}`);
  }
  return parsed.data;
}

/** 보조조회 — GridCanvasC16 (실렌더 여부 미확정, 하단 접이식 섹션 전용) */
export async function fetchAuxRows(params: URLSearchParams): Promise<AuxRow[]> {
  const parsed = auxRowsSchema.safeParse(
    await getJson(`/api/pop/plan-result/aux-rows?${params.toString()}`),
  );
  if (!parsed.success) {
    throw new Error(`응답 형식 불일치: ${parsed.error.issues[0]?.path.join(".")}`);
  }
  return parsed.data;
}
