// app/(protected)/svc/repair-order-inquiry/_lib/api.ts
// 백엔드 /api/svc/repair-order-inquiry 호출 + zod 경계 검증.
// SP(evdm_SSIASCustWorkOrderListQuery) 최종 SELECT 컬럼을 그대로 반영(PascalCase, 별도 매핑 없음).
// ⚠[2026-07-28] 고위험(reception-inquiry와 동일 클래스): 라이브 데이터에서 non-PK 컬럼 다수가 null
// 가능 — z.number()/z.string() non-null 선언은 해당 행에서 .parse() throw → "조회 실패".
// Client.tsx 렌더는 COLUMNS 순회 + String(r[c.key] ?? '') 제네릭 패턴이라 null-safe하므로
// PK(WorkOrderSeq) 외 전 필드를 numOrNull/strOrNull로 복원력화(svcw-query-fix-brief.md FIX1).

import { z } from 'zod';
// 조회 타임아웃 가드 — Phase 3 정책. 이 화면 백엔드는 전용 120s 풀(실사고 대응)이므로
// 클라이언트 상한도 그에 맞춰 넉넉히 둔다(공용 35s 아님).
import { isQueryTimeout, QUERY_TIMEOUT_MESSAGE } from '../../_lib/query-defaults';

const REPAIR_ORDER_CLIENT_TIMEOUT_MS = 125_000;

const numOrNull = z.number().nullable().catch(null);
const strOrNull = z.string().nullable().catch(null);
const strOrNumOrNull = z.union([z.string(), z.number()]).nullable().catch(null);

export const repairOrderRowSchema = z
  .object({
    WorkOrderSeq: z.number(),
    RecvSeq: numOrNull,
    RecvNo: strOrNumOrNull,
    LotNo: strOrNull,
    ItemClassName: strOrNull,
    SerialNo: strOrNull,
    WorkOrderDate: strOrNull,
    EmpSeq: numOrNull,
    EmpName: strOrNull,
    DeptSeq: numOrNull,
    DeptName: strOrNull,
    ItemSeq: numOrNull,
    ItemNo: strOrNull,
    ItemName: strOrNull,
    LaborCost: numOrNull,
    /** 원천 EVDM_TSIASCustWorkOder.IsFinish nchar(2) — .206 sys.columns 실측(2026-07-24): 문자열 '0'/'1'(백엔드 trim 처리). */
    IsFinish: strOrNull,
    FinishDate: strOrNull,
    ChargeType: numOrNull,
    CustSeq: numOrNull,
    CustName: strOrNull,
    WorkOrder: strOrNull,
    Remark: strOrNull,
    BizUnit: strOrNumOrNull,
    BizUnitName: strOrNull,
    PJTSeq: numOrNull,
    PJTNo: strOrNumOrNull,
    DelvSeq: numOrNull,
    DelvNo: strOrNull,
    DelvEmpSeq: numOrNull,
    DelvEmpName: strOrNull,
    DelvDeptSeq: numOrNull,
    DelvDeptName: strOrNull,
    CustNo: strOrNull,
    CCtrSeq: numOrNull,
    UMCCtrKind: numOrNull,
    UMCCtrKindName: strOrNull,
    CCtrName: strOrNull,
    CostType: numOrNull,
    CostTypeName: strOrNull,
    RecvName: strOrNull,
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
  let response: Response;
  try {
    response = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(REPAIR_ORDER_CLIENT_TIMEOUT_MS),
    });
  } catch (e) {
    if (isQueryTimeout(e)) throw new Error(QUERY_TIMEOUT_MESSAGE);
    throw e;
  }
  if (!response.ok) throw new Error(`조회 실패 (HTTP ${response.status})`);
  const body: unknown = await response.json();
  return responseSchema.parse(body).data;
}
