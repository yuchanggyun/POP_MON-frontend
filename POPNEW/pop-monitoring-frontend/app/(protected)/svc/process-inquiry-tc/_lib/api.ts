// app/(protected)/svc/process-inquiry-tc/_lib/api.ts
// 백엔드 /api/svc/process-inquiry-tc 호출 + zod 경계 검증 (in-rate 관용구)
// 원 SP EVDM_SSIASCustProcQuery2(process-inquiry(2002639)와 동일) 이식 —
// 상세: process-inquiry-tc.repository.ts 헤더 주석 참고 (B-2 포트-SELECT, 부분 이식)

import { z } from "zod";
// 조회 타임아웃 가드 — Phase 3 정책(35s 상한 + 안내 문구)
import { isQueryTimeout, QUERY_TIMEOUT_MESSAGE, querySignal } from "../../_lib/query-defaults";

// .catch(null): 타입 불일치(숫자 필드에 문자열 등)도 견딘다 — parse throw로 "0건"이 되는 것 방지.
const strN = z.string().nullable().optional().catch(null);
const numN = z.number().nullable().optional().catch(null);

export const processInquiryTcRowSchema = z
  .object({
    ProcSeq: z.number(),
    ProcNo: strN,
    ProcDate: strN,
    ProcState: numN,
    ProcStateName: strN,
    CustSeq: numN,
    CustName: strN,
    RecvSeq: numN,
    RecvNo: strN,
    RecvName: strN,
    RecvDate: strN,
    RecvTime: strN,
    ReqDate: strN,
    ReqTime: strN,
    ReqName: strN,
    ReqCall: strN,
    ItemSeq: numN,
    ItemNo: strN,
    ItemName: strN,
    Spec: strN,
    SerialNo: strN,
    LotNo: strN,
    ProcDeptSeq: numN,
    ProcDeptName: strN,
    ProcEmpSeq: numN,
    ProcEmpName: strN,
    RecvDeptName: strN,
    RecvEmpName: strN,
    PJTSeq: numN,
    PJTName: strN,
    BizUnit: numN,
    BizUnitName: strN,
    ASState: strN,
    ASCause: strN,
    ASMeasure: strN,
    ASWorkList: strN,
    Remark: strN,
    SMExpKind: numN,
    SMExpKindName: strN,
    UMGuarantType: numN,
    UMGuarantTypeName: strN,
    ASProcCd: numN,
    ASProcName: strN,
    UMCostType: numN,
    UMCostTypeName: strN,
  })
  .passthrough();
export type ProcessInquiryTcRow = z.infer<typeof processInquiryTcRowSchema>;

const responseSchema = z.object({
  data: z.object({
    total: z.number(),
    rows: z.array(processInquiryTcRowSchema),
  }),
});

export type ProcessInquiryTcQuery = {
  procNo?: string;
  serialNo?: string;
  itemName?: string;
  itemNo?: string;
  recvNo?: string;
  lotNo?: string;
  /** 'YYYY-MM-DD' */
  procDateFrom?: string;
  /** 'YYYY-MM-DD' */
  procDateTo?: string;
  custSeq?: string;
  procDeptSeq?: string;
  procEmpSeq?: string;
  pjtSeq?: string;
  bizUnit?: string;
  smExpKind?: string;
  umGuarantType?: string;
  asProcCd?: string;
};

function apiUrl(apiBaseOverride: string | null): string {
  return apiBaseOverride || process.env.NEXT_PUBLIC_API_URL || "";
}

export async function fetchProcessInquiryTc(
  query: ProcessInquiryTcQuery,
  apiBase: string | null = null,
): Promise<{ total: number; rows: ProcessInquiryTcRow[] }> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      qs.set(k, String(v).trim());
    }
  }
  let response: Response;
  try {
    response = await fetch(
      `${apiUrl(apiBase)}/api/svc/process-inquiry-tc${qs.toString() ? `?${qs.toString()}` : ""}`,
      { cache: "no-store", signal: querySignal() },
    );
  } catch (e) {
    if (isQueryTimeout(e)) throw new Error(QUERY_TIMEOUT_MESSAGE);
    throw e;
  }
  if (!response.ok) throw new Error(`조회 실패 (HTTP ${response.status})`);
  const body: unknown = await response.json();
  return responseSchema.parse(body).data;
}
