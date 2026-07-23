// 백엔드 /api/svc/process-inquiry 호출 + zod 경계검증.
import { z } from 'zod';

const strN = z.string().nullable();
const numN = z.number().nullable();

export const processInquiryRowSchema = z
  .object({
    procSeq: z.number(),
    procNo: strN,
    custSeq: z.number(),
    custName: strN,
    recvSeq: numN,
    recvNo: strN,
    recvName: strN,
    procState: numN,
    procStateName: strN,
    procDate: strN,
    procDeptSeq: numN,
    procDeptName: strN,
    procEmpSeq: numN,
    procEmpName: strN,
    pjtSeq: numN,
    pjtName: strN,
    itemSeq: numN,
    itemName: strN,
    itemNo: strN,
    spec: strN,
    serialNo: strN,
    lotNo: strN,
    asHClass: numN,
    asHClassName: strN,
    asMClass: numN,
    asMClassName: strN,
    asLClass: numN,
    asLClassName: strN,
    errHClass: numN,
    errHClassName: strN,
    errMClass: numN,
    errMClassName: strN,
    errLClass: numN,
    errLClassName: strN,
    remark: strN,
    asState: numN,
    asCause: strN,
    asMeasure: strN,
    asWorkList: strN,
    recvDate: strN,
    recvTime: strN,
    reqDate: strN,
    reqTime: strN,
    reqName: strN,
    reqCall: strN,
    recvDeptName: strN,
    recvEmpName: strN,
    bizUnit: numN,
    bizUnitName: strN,
    procPhoto: strN,
    fileSeq: numN,
    repairTime: numN,
    toolSeq: numN,
    toolNo: strN,
    toolName: strN,
    umGuarantTypeName: strN,
    smExpKindName: strN,
    umCostType: numN,
    umCostTypeName: strN,
    asProcCd: numN,
    asProcName: strN,
  })
  .passthrough();
export type ProcessInquiryRow = z.infer<typeof processInquiryRowSchema>;

const responseSchema = z.object({
  data: z.object({
    total: z.number(),
    rows: z.array(processInquiryRowSchema),
  }),
});

export interface ProcessInquiryQuery {
  recvNo?: string;
  procNo?: string;
  serialNo?: string;
  itemNo?: string;
  itemName?: string;
  lotNo?: string;
  procDateFrom?: string; // YYYYMMDD
  procDateTo?: string; // YYYYMMDD
}

function apiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? '';
}

export async function fetchRows(
  query: ProcessInquiryQuery = {},
): Promise<{ total: number; rows: ProcessInquiryRow[] }> {
  const qs = new URLSearchParams();
  Object.entries(query).forEach(([k, v]) => {
    if (v) qs.set(k, v);
  });
  const s = qs.toString();
  const r = await fetch(`${apiUrl()}/api/svc/process-inquiry${s ? `?${s}` : ''}`, {
    cache: 'no-store',
  });
  if (!r.ok) throw new Error(`조회 실패 (${r.status})`);
  const body: unknown = await r.json();
  return responseSchema.parse(body).data;
}
