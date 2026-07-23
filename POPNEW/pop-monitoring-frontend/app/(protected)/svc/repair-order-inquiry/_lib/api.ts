// app/(protected)/svc/repair-order-inquiry/_lib/api.ts
// 백엔드 /api/svc/repair-order-inquiry 호출 + zod 경계 검증.
// SP(evdm_SSIASCustWorkOrderListQuery) 최종 SELECT 컬럼을 그대로 반영(PascalCase, 별도 매핑 없음).

import { z } from 'zod';

export const repairOrderRowSchema = z
  .object({
    WorkOrderSeq: z.number(),
    RecvSeq: z.number(),
    RecvNo: z.union([z.string(), z.number()]),
    LotNo: z.string(),
    ItemClassName: z.string(),
    SerialNo: z.string(),
    WorkOrderDate: z.string(),
    EmpSeq: z.number(),
    EmpName: z.string(),
    DeptSeq: z.number(),
    DeptName: z.string(),
    ItemSeq: z.number(),
    ItemNo: z.string(),
    ItemName: z.string(),
    LaborCost: z.number(),
    /** 원천 EVDM_TSIASCustWorkOder.IsFinish nchar(2) — .206 sys.columns 실측(2026-07-24): 문자열 '0'/'1'(백엔드 trim 처리). */
    IsFinish: z.string(),
    FinishDate: z.string(),
    ChargeType: z.number(),
    CustSeq: z.number(),
    CustName: z.string(),
    WorkOrder: z.string(),
    Remark: z.string(),
    BizUnit: z.union([z.string(), z.number()]),
    BizUnitName: z.string(),
    PJTSeq: z.number(),
    PJTNo: z.union([z.string(), z.number()]),
    DelvSeq: z.number(),
    DelvNo: z.string(),
    DelvEmpSeq: z.number(),
    DelvEmpName: z.string(),
    DelvDeptSeq: z.number(),
    DelvDeptName: z.string(),
    CustNo: z.string(),
    CCtrSeq: z.number(),
    UMCCtrKind: z.number(),
    UMCCtrKindName: z.string(),
    CCtrName: z.string(),
    CostType: z.number(),
    CostTypeName: z.string(),
    RecvName: z.string(),
  })
  .passthrough();
export type RepairOrderRow = z.infer<typeof repairOrderRowSchema>;

const responseSchema = z.object({
  data: z.object({
    total: z.number(),
    rows: z.array(repairOrderRowSchema),
  }),
});

export type RepairOrderInquiryQuery = {
  frDate: string; // 완료일자 시작 'YYYY-MM-DD' (빈값 허용)
  toDate: string; // 완료일자 종료 'YYYY-MM-DD'
  custSeq: string; // 거래처 시퀀스(숫자 문자열)
  itemNo: string; // 품번
  recvNo: string; // 접수번호
  bizUnit: string; // 사업부문
  workOrderDateFr: string; // 지시일자 시작 'YYYY-MM-DD'
  workOrderDateTo: string; // 지시일자 종료 'YYYY-MM-DD'
  chargeType: string; // 유/무상 코드
  itemSeq: string; // 작업명(품목) 시퀀스
  costType: string; // 비용구분 코드
  lotNo: string; // Lot No
};

function apiUrl(apiBaseOverride: string | null): string {
  return apiBaseOverride || process.env.NEXT_PUBLIC_API_URL || '';
}

export async function fetchRepairOrders(
  query: Partial<RepairOrderInquiryQuery>,
  apiBase: string | null = null,
): Promise<{ total: number; rows: RepairOrderRow[] }> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== '') qs.set(k, v);
  }
  const url = `${apiUrl(apiBase)}/api/svc/repair-order-inquiry${qs.toString() ? `?${qs.toString()}` : ''}`;
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`조회 실패 (HTTP ${response.status})`);
  const body: unknown = await response.json();
  return responseSchema.parse(body).data;
}
