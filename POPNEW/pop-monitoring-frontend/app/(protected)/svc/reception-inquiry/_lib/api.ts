// app/(protected)/svc/reception-inquiry/_lib/api.ts
// 백엔드 /api/svc/reception-inquiry 호출 + zod 경계 검증
// SP evdm_SSIASCustRecvListQuery(PgmSeq 2002624) 포트-SELECT 결과 계약 (svc-phase2-recipe STEP C)
// 라이브 표본(db206 TOP 20)으로 타입 확정: useDay만 null 가능, 나머지는 전부 non-null.

import { z } from "zod";

export const receptionInquiryRowSchema = z
  .object({
    recvSeq: z.number(),
    recvNo: z.string(),
    asHClass: z.number(),
    asMClass: z.number(),
    asLClass: z.number(),
    recvDate: z.string(),
    recvTime: z.string(),
    recvDeptSeq: z.number(),
    recvEmpSeq: z.number(),
    reqDate: z.string(),
    reqTime: z.string(),
    reqName: z.string(),
    reqCall: z.string(),
    deptSeq: z.number(),
    empSeq: z.number(),
    chargeType: z.number(),
    pjtSeq: z.number(),
    itemSeq: z.number(),
    serialNo: z.string(),
    remark: z.string(),
    asState: z.string(),
    custSeq: z.number(),
    dvPlaceSeq: z.number(),
    owner: z.string(),
    custName: z.string(),
    asHClassName: z.string(),
    asMClassName: z.string(),
    asLClassName: z.string(),
    recvDeptName: z.string(),
    recvEmpName: z.string(),
    deptName: z.string(),
    empName: z.string(),
    pjtName: z.string(),
    bizUnitName: z.string(),
    itemName: z.string(),
    itemNo: z.string(),
    spec: z.string(),
    lotNo: z.string(),
    suffName: z.string(),
    recvName: z.string(),
    delvCondition: z.string(),
    finishExpDate: z.string(),
    address: z.string(),
    bizUnit: z.number(),
    workProcAreaCd: z.number(),
    toolSeq: z.number(),
    toolNo: z.string(),
    fileSeq: z.number(),
    asProcCd: z.number(),
    umGuarantTypeName: z.string(),
    delvConditionCd: z.string(),
    delvConditionName: z.string(),
    umGuarantType: z.number(),
    dvPlaceName: z.string(),
    dvPlaceEmpName: z.string(),
    dvPlaceAddr: z.string(),
    asProcName: z.string(),
    smExpKind: z.number(),
    smExpKindName: z.string(),
    procSeq: z.number(),
    reqSeq: z.number(),
    inOutDate: z.string(),
    assureDateTo: z.string(),
    assureDateFr: z.string(),
    procNo: z.string(),
    useDay: z.number().nullable(),
    asCheck: z.string(),
    failDate: z.string(),
    claimedDate: z.string(),
    useTime: z.string(),
    approvalStatus: z.string(),
  })
  .passthrough();
export type ReceptionInquiryRow = z.infer<typeof receptionInquiryRowSchema>;

const responseSchema = z.object({
  data: z.object({
    total: z.number(),
    rows: z.array(receptionInquiryRowSchema),
  }),
});

export type ReceptionInquiryQuery = {
  recvDateFr: string; // 'YYYY-MM-DD', 빈값 = 무제한
  recvDateTo: string;
  recvNo: string;
  reqName: string;
  serialNo: string;
  itemNo: string;
  custSeq: string; // 숫자 문자열, 빈값 = 전체
};

function apiUrl(apiBaseOverride: string | null): string {
  return apiBaseOverride || process.env.NEXT_PUBLIC_API_URL || "";
}

export async function fetchReceptionInquiry(
  query: ReceptionInquiryQuery,
  apiBase: string | null,
): Promise<{ total: number; rows: ReceptionInquiryRow[] }> {
  const qs = new URLSearchParams();
  if (query.recvDateFr) qs.set("recvDateFr", query.recvDateFr);
  if (query.recvDateTo) qs.set("recvDateTo", query.recvDateTo);
  if (query.recvNo.trim()) qs.set("recvNo", query.recvNo.trim());
  if (query.reqName.trim()) qs.set("reqName", query.reqName.trim());
  if (query.serialNo.trim()) qs.set("serialNo", query.serialNo.trim());
  if (query.itemNo.trim()) qs.set("itemNo", query.itemNo.trim());
  if (query.custSeq.trim()) qs.set("custSeq", query.custSeq.trim());

  const response = await fetch(
    `${apiUrl(apiBase)}/api/svc/reception-inquiry${qs.toString() ? `?${qs.toString()}` : ""}`,
    { cache: "no-store" },
  );
  if (!response.ok) throw new Error(`조회 실패 (HTTP ${response.status})`);
  const body: unknown = await response.json();
  return responseSchema.parse(body).data;
}
