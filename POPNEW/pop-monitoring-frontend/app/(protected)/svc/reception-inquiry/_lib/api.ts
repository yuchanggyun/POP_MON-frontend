// app/(protected)/svc/reception-inquiry/_lib/api.ts
// 백엔드 /api/svc/reception-inquiry 호출 + zod 경계 검증
// SP evdm_SSIASCustRecvListQuery(PgmSeq 2002624) 포트-SELECT 결과 계약 (svc-phase2-recipe STEP C)
// ⚠[2026-07-28 정정] 초기엔 useDay만 null로 확정했으나 라이브 4026행 재검증에서
// smExpKind/dvPlaceSeq 등도 null 실재 확인 → z.number() non-null 필드에서 .parse() throw
// (fetch 200이나 렌더 실패, "조회 실패"). process-cost-inquiry의 numOrNull/strOrNull 복원력
// 패턴(svcw-query-fix-brief.md FIX1)을 적용해 PK(recvSeq) 외 전 필드를 null-tolerant화.

import { z } from "zod";
// 조회 타임아웃 가드 — Phase 3 정책(35s 상한 + 안내 문구)
import { isQueryTimeout, QUERY_TIMEOUT_MESSAGE, querySignal } from "../../_lib/query-defaults";

const numOrNull = z.number().nullable().catch(null);
const strOrNull = z.string().nullable().catch(null);

export const receptionInquiryRowSchema = z
  .object({
    recvSeq: z.number(),
    recvNo: strOrNull,
    asHClass: numOrNull,
    asMClass: numOrNull,
    asLClass: numOrNull,
    recvDate: strOrNull,
    recvTime: strOrNull,
    recvDeptSeq: numOrNull,
    recvEmpSeq: numOrNull,
    reqDate: strOrNull,
    reqTime: strOrNull,
    reqName: strOrNull,
    reqCall: strOrNull,
    deptSeq: numOrNull,
    empSeq: numOrNull,
    chargeType: numOrNull,
    pjtSeq: numOrNull,
    itemSeq: numOrNull,
    serialNo: strOrNull,
    remark: strOrNull,
    asState: strOrNull,
    custSeq: numOrNull,
    dvPlaceSeq: numOrNull,
    owner: strOrNull,
    custName: strOrNull,
    asHClassName: strOrNull,
    asMClassName: strOrNull,
    asLClassName: strOrNull,
    recvDeptName: strOrNull,
    recvEmpName: strOrNull,
    deptName: strOrNull,
    empName: strOrNull,
    pjtName: strOrNull,
    bizUnitName: strOrNull,
    itemName: strOrNull,
    itemNo: strOrNull,
    spec: strOrNull,
    lotNo: strOrNull,
    suffName: strOrNull,
    recvName: strOrNull,
    delvCondition: strOrNull,
    finishExpDate: strOrNull,
    address: strOrNull,
    bizUnit: numOrNull,
    workProcAreaCd: numOrNull,
    toolSeq: numOrNull,
    toolNo: strOrNull,
    fileSeq: numOrNull,
    asProcCd: numOrNull,
    umGuarantTypeName: strOrNull,
    delvConditionCd: strOrNull,
    delvConditionName: strOrNull,
    umGuarantType: numOrNull,
    dvPlaceName: strOrNull,
    dvPlaceEmpName: strOrNull,
    dvPlaceAddr: strOrNull,
    asProcName: strOrNull,
    smExpKind: numOrNull,
    smExpKindName: strOrNull,
    procSeq: numOrNull,
    reqSeq: numOrNull,
    inOutDate: strOrNull,
    assureDateTo: strOrNull,
    assureDateFr: strOrNull,
    procNo: strOrNull,
    useDay: numOrNull,
    asCheck: strOrNull,
    failDate: strOrNull,
    claimedDate: strOrNull,
    useTime: strOrNull,
    approvalStatus: strOrNull,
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

  let response: Response;
  try {
    response = await fetch(
      `${apiUrl(apiBase)}/api/svc/reception-inquiry${qs.toString() ? `?${qs.toString()}` : ""}`,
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
