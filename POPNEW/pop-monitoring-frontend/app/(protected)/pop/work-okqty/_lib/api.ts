// app/(protected)/pop/work-okqty/_lib/api.ts
// 백엔드 /api/pop/work-okqty/* 호출 + zod 경계 검증 (브리프 C표 59컬럼)
//
// 백엔드 전역 ResponseInterceptor가 {success,data,meta} 봉투로 응답을 감싸고, 오류는
// GlobalExceptionFilter가 {success:false,error:{code,message},meta}로 반환한다
// (pop-monitoring-backend main.ts + common/interceptors/response.interceptor.ts +
// common/filters/global-exception.filter.ts). zod 실패는 조용히 0건이 되지 않도록
// 반드시 throw — Client가 배너로 표시한다.
import { z } from "zod";

export const rowSchema = z.object({
  prodPlanNo: z.string(),
  workOrderNo: z.string(),
  workOrderSeq: z.number(),
  workOrderSerl: z.number(),
  workingDate: z.string(),
  modelName: z.string(),
  serialNo: z.string(),
  procTypeName: z.string(),
  toTalWorkTime: z.string(),
  allToTalWorkTime: z.string(),
  monthlyOKQty: z.number().nullable(),
  allOKQty: z.number().nullable(),
  procHour: z.number().nullable(),
  workCenterSeq: z.number(),
  goodItemSeq: z.number(),
  procRev: z.string(),
  itemBomRevName: z.string(),
  procSeq: z.number(),
  pjtSeq: z.number(),
  wbsSeq: z.number(),
  assyItemSeq: z.number(),
  prodUnitSeq: z.number(),
  orderQty: z.number(),
  progressQty: z.number(),
  workStartTime: z.string(),
  workEndTime: z.string(),
  workHour: z.number(),
  empSeq: z.number(),
  workerQty: z.number(),
  realLotNo: z.string(),
  workType: z.number(),
  remark: z.string(),
  chainGoodsSeq: z.number(),
  isProcQC: z.number(),
  isLastProc: z.number(),
  isPjt: z.number(),
  factUnit: z.number(),
  deptSeq: z.number(),
  custSeq: z.number(),
  workDate: z.string(),
  badQty: z.number(),
  stdUnitBadQty: z.number(),
  serialNoFrom: z.string(),
  workCondition1: z.string(),
  workCondition2: z.string(),
  workCondition3: z.string(),
  workCondition4: z.number(),
  workCondition5: z.number(),
  workCondition6: z.number(),
  subEtcInSeq: z.number(),
  fromSeq: z.number(),
  fromSerl: z.number(),
  fromQty: z.number(),
  fromTableSeq: z.number(),
  toTableSeq: z.number(),
  fromPgmSeq: z.number(),
  toPgmSeq: z.number(),
  prevFromTableSeq: z.number(),
  flag: z.string(),
});
export type Row = z.infer<typeof rowSchema>;
const rowsSchema = z.array(rowSchema);

const factUnitSchema = z.object({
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

export async function fetchRows(params: URLSearchParams): Promise<Row[]> {
  const response = await fetch(
    `${apiUrl()}/api/pop/work-okqty/rows?${params.toString()}`,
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
  const response = await fetch(`${apiUrl()}/api/pop/work-okqty/fact-units`, {
    cache: "no-store",
  });
  const data = await readEnvelope(response);
  const parsed = factUnitsSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error(`응답 형식 불일치: ${parsed.error.issues[0]?.path.join(".")}`);
  }
  return parsed.data;
}
