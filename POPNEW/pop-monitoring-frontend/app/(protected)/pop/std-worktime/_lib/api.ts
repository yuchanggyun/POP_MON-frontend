// app/(protected)/pop/std-worktime/_lib/api.ts
// 백엔드 /api/pop/std-worktime/* 호출 + zod 경계 검증
import { z } from "zod";

// 브리프 C표 실출력 9컬럼(camelCase). Process1~5는 SP가 미배정 시 NULL을 반환한다.
export const rowSchema = z.object({
  templateSeq: z.number(),
  prodPlanNo: z.string(),
  modelName: z.string(),
  serialNo: z.string(),
  process1: z.string().nullable(),
  process2: z.string().nullable(),
  process3: z.string().nullable(),
  process4: z.string().nullable(),
  process5: z.string().nullable(),
});
export type Row = z.infer<typeof rowSchema>;
const rowsSchema = z.array(rowSchema);

export const factUnitSchema = z.object({
  factUnit: z.number(),
  factUnitName: z.string(),
});
export type FactUnit = z.infer<typeof factUnitSchema>;
const factUnitsSchema = z.array(factUnitSchema);

function apiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL || "";
}

function extractErrorMessage(body: unknown): string | undefined {
  const message = (body as { message?: string | string[] } | null)?.message;
  return Array.isArray(message) ? message.join(", ") : message;
}

/** 생산사업장 콤보 (코드헬프 60001) */
export async function fetchFactUnits(): Promise<FactUnit[]> {
  const response = await fetch(
    `${apiUrl()}/api/pop/std-worktime/fact-units`,
    { cache: "no-store" },
  );
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(extractErrorMessage(body) || `HTTP ${response.status}`);
  }
  const parsed = factUnitsSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new Error(`응답 형식 불일치: ${parsed.error.issues[0]?.path.join(".")}`);
  }
  return parsed.data;
}

/** zod 실패는 조용히 0건이 되지 않도록 반드시 throw — Client가 배너로 표시 */
export async function fetchRows(params: URLSearchParams): Promise<Row[]> {
  const response = await fetch(
    `${apiUrl()}/api/pop/std-worktime/rows?${params.toString()}`,
    { cache: "no-store" },
  );
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(extractErrorMessage(body) || `HTTP ${response.status}`);
  }
  const parsed = rowsSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new Error(`응답 형식 불일치: ${parsed.error.issues[0]?.path.join(".")}`);
  }
  return parsed.data;
}
