// app/(protected)/pop/work-matout/_lib/api.ts
// 백엔드 /api/pop/work-matout/* 호출 + zod 경계 검증
//
// 백엔드 전역 ResponseInterceptor가 {success,data,meta} 봉투로 응답을 감싸고, 오류는
// GlobalExceptionFilter가 {success:false,error:{code,message},meta}로 반환한다
// (pop-monitoring-backend main.ts + common/interceptors/response.interceptor.ts +
// common/filters/global-exception.filter.ts). zod 실패는 조용히 0건이 되지 않도록
// 반드시 throw — Client가 배너로 표시한다.
import { z } from "zod";

// 브리프 C표 15컬럼(camelCase). 날짜/계산식 컬럼은 문자열 그대로 유지.
export const rowSchema = z.object({
  workOrderSeq: z.number(),
  workOrderSerl: z.number(),
  workOrderNoMat: z.string().nullable(),
  workOrderNo: z.string().nullable(),
  prodPlanNo: z.string().nullable(),
  workingDate: z.string().nullable(),
  modelName: z.string().nullable(),
  serialNo: z.string().nullable(),
  procTypeName: z.string().nullable(),
  templatProcNo: z.string().nullable(),
  toTalWorkTime: z.string().nullable(),
  allToTalWorkTime: z.string().nullable(),
  flag: z.string().nullable(),
  okQty: z.number().nullable(),
  allOKQty: z.number().nullable(),
});
export type Row = z.infer<typeof rowSchema>;
const rowsSchema = z.array(rowSchema);

export const factUnitSchema = z.object({
  factUnit: z.number(),
  factUnitName: z.string(),
});
export type FactUnitRow = z.infer<typeof factUnitSchema>;
const factUnitsSchema = z.array(factUnitSchema);

function apiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL || "";
}

interface Envelope<T> {
  success: boolean;
  data?: T;
  error?: { code?: string; message?: string };
}

async function readEnvelope(res: Response): Promise<unknown> {
  const body = (await res.json().catch(() => null)) as Envelope<unknown> | null;
  if (!res.ok) {
    throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
  }
  return body?.data;
}

export interface WorkMatoutQuery {
  factUnit?: number;
  workingDate?: string; // YYYYMM
  workOrderNo?: string;
  prodPlanNo?: string;
}

/** zod 실패는 조용히 0건이 되지 않도록 반드시 throw — Client가 배너로 표시 */
export async function fetchRows(query: WorkMatoutQuery): Promise<Row[]> {
  const params = new URLSearchParams();
  if (query.factUnit != null) params.set("factUnit", String(query.factUnit));
  if (query.workingDate) params.set("workingDate", query.workingDate);
  if (query.workOrderNo) params.set("workOrderNo", query.workOrderNo);
  if (query.prodPlanNo) params.set("prodPlanNo", query.prodPlanNo);

  const response = await fetch(
    `${apiUrl()}/api/pop/work-matout/rows?${params.toString()}`,
    { cache: "no-store" },
  );
  const data = await readEnvelope(response);
  const parsed = rowsSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error(`응답 형식 불일치: ${parsed.error.issues[0]?.path.join(".")}`);
  }
  return parsed.data;
}

/** 생산사업장 콤보 — proc-type-work/fact-units 로직 복제 (READ 참조, cross-import 아님) */
export async function fetchFactUnits(): Promise<FactUnitRow[]> {
  const response = await fetch(`${apiUrl()}/api/pop/work-matout/fact-units`, {
    cache: "no-store",
  });
  const data = await readEnvelope(response);
  const parsed = factUnitsSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error(`응답 형식 불일치: ${parsed.error.issues[0]?.path.join(".")}`);
  }
  return parsed.data;
}
