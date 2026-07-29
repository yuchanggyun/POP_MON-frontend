// app/(protected)/pop/mm-out-req-item/_lib/api.ts
// 백엔드 /api/pop/mm-out-req-item/* 호출 + zod 경계 검증
//
// 백엔드 전역 ResponseInterceptor가 {success,data,meta} 봉투로 감싸고, 오류는
// GlobalExceptionFilter가 {success:false,error:{code,message}}로 반환한다.
// zod 실패는 조용히 0건이 되지 않도록 반드시 throw — Client가 배너로 표시한다.
import { z } from "zod";

/** SP 실측 73컬럼 → camelCase (백엔드 mm-out-req-item.util.ts 계약과 1:1) */
export const rowSchema = z.object({
  idxNo: z.number().nullable(),
  isStop: z.string().nullable(),
  isStopRemark: z.string().nullable(),
  isConfirm: z.string().nullable(),
  reqDate: z.string().nullable(),
  outReqNo: z.string().nullable(),
  deptName: z.string().nullable(),
  empName: z.string().nullable(),
  workOrderNo: z.string().nullable(),
  assyItemName: z.string().nullable(),
  assyItemNo: z.string().nullable(),
  assyItemSpec: z.string().nullable(),
  assyUnitName: z.string().nullable(),
  procName: z.string().nullable(),
  orderQty: z.number().nullable(),
  workDate: z.string().nullable(),
  itemName: z.string().nullable(),
  itemNo: z.string().nullable(),
  itemSeq: z.number().nullable(),
  spec: z.string().nullable(),
  unitName: z.string().nullable(),
  qty: z.number().nullable(),
  useTypeName: z.string().nullable(),
  progStatus: z.string().nullable(),
  progStatusSeq: z.number().nullable(),
  progQty: z.number().nullable(),
  leftQty: z.number().nullable(),
  remark: z.string().nullable(),
  factUnit: z.number().nullable(),
  factUnitName: z.string().nullable(),
  outReqSeq: z.number().nullable(),
  outReqGoodSerl: z.number().nullable(),
  outReqItemSerl: z.number().nullable(),
  useType: z.number().nullable(),
  deptSeq: z.number().nullable(),
  isReturn: z.string().nullable(),
  rfactor: z.number().nullable(),
  pjtName: z.string().nullable(),
  pjtNo: z.string().nullable(),
  wbsName: z.string().nullable(),
  pjtSeq: z.number().nullable(),
  wbsSeq: z.number().nullable(),
  outWHSeq: z.number().nullable(),
  inWHSeq: z.number().nullable(),
  outWHName: z.string().nullable(),
  inWHName: z.string().nullable(),
  prodPlanNo: z.string().nullable(),
  realLotNo: z.string().nullable(),
  workCenterSeq: z.number().nullable(),
  workCenterName: z.string().nullable(),
  matOutType: z.number().nullable(),
  matOutTypeName: z.string().nullable(),
  custSeq: z.number().nullable(),
  custName: z.string().nullable(),
  custName1: z.string().nullable(),
  stockQty: z.number().nullable(),
  isOutSide: z.string().nullable(),
  supplyContCustSeq: z.number().nullable(),
  itemClassName: z.string().nullable(),
  modelFrom: z.string().nullable(),
  modelTo: z.string().nullable(),
  workOrderSeq: z.number().nullable(),
  workOrderSerl: z.number().nullable(),
  productDate: z.string().nullable(),
  inQty: z.number().nullable(),
  bomRemark: z.string().nullable(),
  goodItemSeq: z.number().nullable(),
  location: z.string().nullable(),
  price: z.number().nullable(),
  amt: z.number().nullable(),
  memo6: z.string().nullable(),
  outCheck: z.string().nullable(),
  consignedMatYN: z.string().nullable(),
});
export type Row = z.infer<typeof rowSchema>;

export const totalsSchema = z.object({
  qty: z.number(),
  progQty: z.number(),
  leftQty: z.number(),
  amt: z.number(),
});
export type Totals = z.infer<typeof totalsSchema>;

/**
 * 조회 1회의 결과 스냅샷 (S-10 표준형).
 *
 * 이전에는 `{rows, total, page, pageSize}` 였고 페이지를 넘길 때마다 서버에 다시 물었다.
 * 그러면 SP가 페이지 수만큼 재실행되는데, 이 SP에는 `ORDER BY`가 없어 실행마다 행 순서가
 * 달라진다 → 중복·누락(R-06). 이제는 **한 번 받아서 화면 안에서 나눠 본다.**
 */
const snapshotSchema = z.object({
  /** SQL이 준 순서 그대로. 화면에서 재정렬하지 않는다(S-01) */
  rows: z.array(rowSchema),
  rowCount: z.number(),
  /** ★ null = "총건수를 알 수 없음"(상한 도달). 0으로 대체하면 안 된다 */
  total: z.number().nullable(),
  atCap: z.boolean(),
  capN: z.number().nullable(),
  capSource: z.enum(["sql", "none"]),
  totals: totalsSchema,
  /** true면 합계는 상한까지의 부분합계다 */
  totalsPartial: z.boolean(),
  elapsedMs: z.number(),
  timeoutMs: z.number(),
});
export type RowsSnapshot = z.infer<typeof snapshotSchema>;

export const factUnitSchema = z.object({
  factUnit: z.number(),
  factUnitName: z.string(),
});
export type FactUnitRow = z.infer<typeof factUnitSchema>;
const factUnitsSchema = z.array(factUnitSchema);

/* --- 코드헬프 (요청부서 343건 · 창고 396건 · 요청자 2,936건 검색형) --- */

export const deptSchema = z.object({
  deptSeq: z.number(),
  deptName: z.string().nullable(),
  isUse: z.string().nullable(),
});
export type DeptRow = z.infer<typeof deptSchema>;
const deptsSchema = z.array(deptSchema);

export const warehouseSchema = z.object({
  whSeq: z.number(),
  whName: z.string().nullable(),
  factUnitName: z.string().nullable(),
  whKindName: z.string().nullable(),
});
export type WarehouseRow = z.infer<typeof warehouseSchema>;
const warehousesSchema = z.array(warehouseSchema);

export const empSchema = z.object({
  empSeq: z.number(),
  empName: z.string().nullable(),
  empId: z.string().nullable(),
  deptName: z.string().nullable(),
});
export type EmpRow = z.infer<typeof empSchema>;
const empsSchema = z.array(empSchema);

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

/**
 * 조회조건 — 원화면 SP가 **실제로 적용하는** 파라미터만 둔다.
 * (SP WHERE 절 전수 분석 근거: docs/erp-mm-out-web/recon §3.5b)
 *
 * 제외: itemClassName(SP 주석처리로 무시), delvCustSeq(SP 본문 사용 0회)
 */
export interface MmOutReqItemQuery {
  reqDate?: string; // YYYYMMDD
  reqDateTo?: string;
  factUnit?: number;
  deptSeq?: number;
  empSeq?: number;
  inWHSeq?: number;
  outWHSeq?: number;
  outReqNo?: string;
  workOrderNo?: string;
  procName?: string;
  workDate?: string;
  workDateTo?: string;
  itemName?: string;
  itemNo?: string;
  /** 진행상태 **코드**(int). 문자열을 넘기면 SP가 500 — constants.ts 참조 */
  progStatus?: number;
  /** 출고구분 코드 — 0 / 6044001 생산출고 / 6044002 생산추가출고 (QA Q14) */
  useType?: number;
  prodPlanNo?: string;
  workCenterName?: string;
  /**
   * 호기 — SP 선언은 NVARCHAR이나 WHERE는 int 비교라 **숫자만** (QA Q2).
   * ※ 프로젝트(pjtName)·프로젝트번호(pjtNo)는 제거했다 — 2026년 PJTSeq 실값 0건이라
   *   어떤 값을 넣어도 항상 0행이다(QA Q4).
   */
  modelFrom?: number;
  modelTo?: number;
  productDate?: string;
  productDateTo?: string;
  dbProductDateCheck?: string;
  // ※ page/pageSize 는 없다. 서버가 400으로 거절한다(S-10).
  //   표시 분할은 화면이 스냅샷 안에서 한다 — 서버에 페이지를 다시 묻지 않는다.
}

/** 조회 — 이 호출 1번이 SP 1번이다. 페이지를 넘길 때 다시 부르지 않는다. */
export async function fetchRows(
  query: MmOutReqItemQuery,
): Promise<RowsSnapshot> {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === "") continue;
    params.set(k, String(v));
  }

  const response = await fetch(
    `${apiUrl()}/api/pop/mm-out-req-item/rows?${params.toString()}`,
    { cache: "no-store" },
  );
  const data = await readEnvelope(response);
  const parsed = snapshotSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error(
      `응답 형식 불일치: ${parsed.error.issues[0]?.path.join(".")}`,
    );
  }
  return parsed.data;
}

/** 코드헬프 공통 — 경로 + zod 스키마로 파싱. 실패는 반드시 throw */
async function fetchCodeHelp<T>(
  path: string,
  schema: z.ZodType<T>,
  label: string,
): Promise<T> {
  const response = await fetch(`${apiUrl()}/api/pop/mm-out-req-item/${path}`, {
    cache: "no-store",
  });
  const data = await readEnvelope(response);
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new Error(
      `${label} 응답 형식 불일치: ${parsed.error.issues[0]?.path.join(".")}`,
    );
  }
  return parsed.data;
}

export function fetchFactUnits(): Promise<FactUnitRow[]> {
  return fetchCodeHelp("fact-units", factUnitsSchema, "생산사업장");
}

export function fetchDepts(): Promise<DeptRow[]> {
  return fetchCodeHelp("depts", deptsSchema, "요청부서");
}

export function fetchWarehouses(): Promise<WarehouseRow[]> {
  return fetchCodeHelp("warehouses", warehousesSchema, "창고");
}

/** 요청자는 2,936건이라 키워드 검색형 — 빈 키워드는 백엔드가 400으로 막는다 */
export function fetchEmps(keyword: string): Promise<EmpRow[]> {
  return fetchCodeHelp(
    `emps?keyword=${encodeURIComponent(keyword)}`,
    empsSchema,
    "요청자",
  );
}
