// 백엔드 /api/svc/process-inquiry 호출 + zod 경계검증.
import { z } from 'zod';
// 조회 타임아웃 가드 — Phase 3 정책(35s 상한 + 안내 문구)
import { isQueryTimeout, QUERY_TIMEOUT_MESSAGE, querySignal } from '../../_lib/query-defaults';

// .catch(null): null뿐 아니라 타입 불일치(예: 숫자 필드에 문자열)도 견딘다 — process-cost-inquiry 패턴.
// (b588e50이 .nullable()만 넣어 asState 등 오라벨 필드에서 여전히 throw하던 것을 정정)
const strN = z.string().nullable().catch(null);
const numN = z.number().nullable().catch(null);

export const processInquiryRowSchema = z
  .object({
    procSeq: z.number(),
    procNo: strN,
    custSeq: numN,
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
    asState: strN,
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
  let r: Response;
  try {
    r = await fetch(`${apiUrl()}/api/svc/process-inquiry${s ? `?${s}` : ''}`, {
      cache: 'no-store',
      signal: querySignal(),
    });
  } catch (e) {
    if (isQueryTimeout(e)) throw new Error(QUERY_TIMEOUT_MESSAGE);
    throw e;
  }
  if (!r.ok) throw new Error(`조회 실패 (${r.status})`);
  const body: unknown = await r.json();
  return responseSchema.parse(body).data;
}
