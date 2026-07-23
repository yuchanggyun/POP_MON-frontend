// app/(protected)/pop/std-worktime/_lib/api.ts
// 백엔드 /api/pop/std-worktime/* 호출 + zod 경계 검증
//
// 백엔드 전역 ResponseInterceptor가 {success,data,meta} 봉투로 응답을 감싸고, 오류는
// GlobalExceptionFilter가 {success:false,error:{code,message},meta}로 반환한다
// (pop-monitoring-backend main.ts + common/interceptors/response.interceptor.ts +
// common/filters/global-exception.filter.ts — work-okqty/_lib/api.ts 참조 패턴).
// BE의 156→[] 흡수(brief §F/§H.1a)도 이 봉투를 그대로 타므로 빈 배열은
// {success:true,data:[]}로 온다 — 이 파일에서 추가 처리 불필요.
// zod 실패는 조용히 0건이 되지 않도록 반드시 throw — Client가 배너로 표시한다.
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

/** 생산사업장 콤보 (코드헬프 60001) */
export async function fetchFactUnits(): Promise<FactUnit[]> {
  const response = await fetch(
    `${apiUrl()}/api/pop/std-worktime/fact-units`,
    { cache: "no-store" },
  );
  const data = await readEnvelope(response);
  const parsed = factUnitsSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error(`응답 형식 불일치: ${parsed.error.issues[0]?.path.join(".")}`);
  }
  return parsed.data;
}

export async function fetchRows(params: URLSearchParams): Promise<Row[]> {
  const response = await fetch(
    `${apiUrl()}/api/pop/std-worktime/rows?${params.toString()}`,
    { cache: "no-store" },
  );
  const data = await readEnvelope(response);
  const parsed = rowsSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error(`응답 형식 불일치: ${parsed.error.issues[0]?.path.join(".")}`);
  }
  return parsed.data;
}
