// app/(protected)/svc/process-cost-inquiry/_lib/api.ts
// 백엔드 /api/svc/process-cost-inquiry 호출 + zod 경계검증.
// 원SP evdm_SSIASCustProcCostQuery(EXEC)는 78개 컬럼을 반환 — 화면 표시는 핵심 컬럼만 typed,
// 나머지는 .passthrough()로 보존(스키마 누락으로 인한 데이터 손실 방지).

import { z } from "zod";
// 조회 타임아웃 가드 — Phase 3 정책(35s 상한 + 안내 문구)
import { isQueryTimeout, QUERY_TIMEOUT_MESSAGE, querySignal } from "../../_lib/query-defaults";

const numOrNull = z.number().nullable().catch(null);
const strOrNull = z.string().nullable().catch(null);

export const processCostRowSchema = z
  .object({
    ProcSeq: z.number(),
    ProcNo: strOrNull,
    ProcDate: strOrNull,
    RecvNo: strOrNull,
    BizUnit: numOrNull,
    BizUnitName: strOrNull,
    CustSeq: numOrNull,
    CustName: strOrNull,
    ItemSeq: numOrNull,
    ItemName: strOrNull,
    ItemNo: strOrNull,
    UnitSeq: numOrNull,
    UnitName: strOrNull,
    Qty: numOrNull,
    Price: numOrNull,
    CurAmt: numOrNull,
    CurVat: numOrNull,
    TotalAmt: numOrNull,
    UMCostType: numOrNull,
    UMCostTypeName: strOrNull,
    SMChargeType: numOrNull,
    SMChargeTypeName: strOrNull,
    OutType: numOrNull,
    OutTypeName: strOrNull,
    EmpSeq: numOrNull,
    EmpName: strOrNull,
    DeptSeq: numOrNull,
    DeptName: strOrNull,
    SerialNo: strOrNull,
    LotNo: strOrNull,
    SuffName: strOrNull,
    ProgressStatus: strOrNull,
    CfmStatus: strOrNull,
  })
  .passthrough();

export type ProcessCostRow = z.infer<typeof processCostRowSchema>;

const resultSchema = z.object({
  total: z.number(),
  rows: z.array(processCostRowSchema),
});

export type ProcessCostInquiryResult = z.infer<typeof resultSchema>;

export interface ProcessCostInquiryFilters {
  procDateFr: string; // YYYYMMDD
  procDateTo: string; // YYYYMMDD
  procNo?: string;
  itemName?: string;
  itemNo?: string;
  recvNo?: string;
  serialNo?: string;
  lotNo?: string;
  suffName?: string;
  custSeq?: number;
  bizUnit?: number;
  empSeq?: number;
  deptSeq?: number;
  smChargeType?: number;
  umCostType?: number;
  smExpType?: number;
  asProcCd?: number;
  includeCost?: boolean;
}

function apiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? "";
}

function buildQuery(f: ProcessCostInquiryFilters): string {
  const sp = new URLSearchParams();
  const setStr = (k: string, v: string | undefined) => {
    if (v && v.trim() !== "") sp.set(k, v.trim());
  };
  const setNum = (k: string, v: number | undefined) => {
    if (v !== undefined && v !== 0) sp.set(k, String(v));
  };
  setStr("procDateFr", f.procDateFr);
  setStr("procDateTo", f.procDateTo);
  setStr("procNo", f.procNo);
  setStr("itemName", f.itemName);
  setStr("itemNo", f.itemNo);
  setStr("recvNo", f.recvNo);
  setStr("serialNo", f.serialNo);
  setStr("lotNo", f.lotNo);
  setStr("suffName", f.suffName);
  setNum("custSeq", f.custSeq);
  setNum("bizUnit", f.bizUnit);
  setNum("empSeq", f.empSeq);
  setNum("deptSeq", f.deptSeq);
  setNum("smChargeType", f.smChargeType);
  setNum("umCostType", f.umCostType);
  setNum("smExpType", f.smExpType);
  setNum("asProcCd", f.asProcCd);
  if (f.includeCost) sp.set("includeCost", "1");
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

export async function fetchProcessCostInquiry(
  filters: ProcessCostInquiryFilters,
): Promise<ProcessCostInquiryResult> {
  let r: Response;
  try {
    r = await fetch(
      `${apiUrl()}/api/svc/process-cost-inquiry${buildQuery(filters)}`,
      { cache: "no-store", signal: querySignal() },
    );
  } catch (e) {
    if (isQueryTimeout(e)) throw new Error(QUERY_TIMEOUT_MESSAGE);
    throw e;
  }
  const body: unknown = await r.json().catch(() => null);
  if (!r.ok) {
    const msg = (body as { message?: string | string[] } | null)?.message;
    throw new Error(
      Array.isArray(msg) ? msg.join(", ") : (msg ?? `조회 실패 (${r.status})`),
    );
  }
  const parsed = z.object({ success: z.boolean(), data: resultSchema }).parse(body);
  return parsed.data;
}
