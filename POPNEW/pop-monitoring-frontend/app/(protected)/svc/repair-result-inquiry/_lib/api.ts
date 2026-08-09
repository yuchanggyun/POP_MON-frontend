// app/(protected)/svc/repair-result-inquiry/_lib/api.ts
// 백엔드 /api/svc/repair-result-inquiry 호출 + zod 경계 검증 (in-rate 관용구)
// 원화면 FrmSIASCustWorkOrderResultList_evdm (PgmSeq 2003326, 서비스정비처리결과조회)
// ⚠[2026-07-28] 고위험(reception-inquiry와 동일 클래스): z.number()/z.string() non-null
// 필드가 라이브 데이터 null 행에서 .parse() throw 가능 — PK(workProgressSeq) 외 전 필드를
// numOrNull/strOrNull로 복원력화(svcw-query-fix-brief.md FIX1). Client.tsx의 money()도
// laborCost/partAmt가 null일 때 안전하도록 함께 수정.

import { z } from 'zod';
// 조회 타임아웃 가드 — Phase 3 정책(35s 상한 + 안내 문구)
import { isQueryTimeout, QUERY_TIMEOUT_MESSAGE, querySignal } from '../../_lib/query-defaults';

const numOrNull = z.number().nullable().catch(null);
const strOrNull = z.string().nullable().catch(null);

export const repairResultInquiryRowSchema = z
  .object({
    workProgressSeq: z.number(),
    workOrderSeq: numOrNull,
    recvSeq: numOrNull,
    recvNo: strOrNull,
    workOrderDate: strOrNull,
    empSeq: numOrNull,
    empName: strOrNull,
    itemSeq: numOrNull,
    itemNo: strOrNull,
    itemName: strOrNull,
    laborCost: numOrNull,
    /** 원천 nchar(1): '1'=완료, 그 외='0' 등 */
    isFinish: strOrNull,
    finishDate: strOrNull,
    chargeType: numOrNull,
    custSeq: numOrNull,
    custName: strOrNull,
    custNameTxt: strOrNull,
    workOrder: strOrNull,
    remark: strOrNull,
    workFrDate: strOrNull,
    workToDate: strOrNull,
    costType: numOrNull,
    costTypeName: strOrNull,
    cCtrSeq: numOrNull,
    cCtrName: strOrNull,
    confirm: strOrNull,
    workProgress: strOrNull,
    workResult: strOrNull,
    workDueDate: strOrNull,
    partAmt: numOrNull,
  })
  .passthrough();
export type RepairResultInquiryRow = z.infer<typeof repairResultInquiryRowSchema>;

const responseSchema = z.object({
  data: z.object({
    total: z.number(),
    rows: z.array(repairResultInquiryRowSchema),
  }),
});

export type RepairResultInquiryQuery = {
  custSeq?: string;
  recvNo?: string;
  bizUnit?: string;
  finishDateFrom?: string;
  finishDateTo?: string;
  workOrderDateFrom?: string;
  workOrderDateTo?: string;
};

function apiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? '';
}

export async function fetchRepairResultInquiry(
  query: RepairResultInquiryQuery,
): Promise<{ total: number; rows: RepairResultInquiryRow[] }> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== '') qs.set(k, v);
  }
  const url = `${apiUrl()}/api/svc/repair-result-inquiry${qs.toString() ? `?${qs.toString()}` : ''}`;
  let response: Response;
  try {
    response = await fetch(url, { cache: 'no-store', signal: querySignal() });
  } catch (e) {
    if (isQueryTimeout(e)) throw new Error(QUERY_TIMEOUT_MESSAGE);
    throw e;
  }
  if (!response.ok) throw new Error(`조회 실패 (HTTP ${response.status})`);
  const body: unknown = await response.json();
  return responseSchema.parse(body).data;
}
