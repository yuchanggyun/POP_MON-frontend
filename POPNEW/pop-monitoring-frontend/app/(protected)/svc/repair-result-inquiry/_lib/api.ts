// app/(protected)/svc/repair-result-inquiry/_lib/api.ts
// 백엔드 /api/svc/repair-result-inquiry 호출 + zod 경계 검증 (in-rate 관용구)
// 원화면 FrmSIASCustWorkOrderResultList_evdm (PgmSeq 2003326, 서비스정비처리결과조회)

import { z } from 'zod';

export const repairResultInquiryRowSchema = z
  .object({
    workProgressSeq: z.number(),
    workOrderSeq: z.number(),
    recvSeq: z.number(),
    recvNo: z.string(),
    workOrderDate: z.string(),
    empSeq: z.number(),
    empName: z.string(),
    itemSeq: z.number(),
    itemNo: z.string(),
    itemName: z.string(),
    laborCost: z.number(),
    /** 원천 nchar(1): '1'=완료, 그 외='0' 등 */
    isFinish: z.string(),
    finishDate: z.string(),
    chargeType: z.number(),
    custSeq: z.number(),
    custName: z.string(),
    custNameTxt: z.string(),
    workOrder: z.string(),
    remark: z.string(),
    workFrDate: z.string(),
    workToDate: z.string(),
    costType: z.number(),
    costTypeName: z.string(),
    cCtrSeq: z.number(),
    cCtrName: z.string(),
    confirm: z.string(),
    workProgress: z.string(),
    workResult: z.string(),
    workDueDate: z.string(),
    partAmt: z.number(),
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
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`조회 실패 (HTTP ${response.status})`);
  const body: unknown = await response.json();
  return responseSchema.parse(body).data;
}
