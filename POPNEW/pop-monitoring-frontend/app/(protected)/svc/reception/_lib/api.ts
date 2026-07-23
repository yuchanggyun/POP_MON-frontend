// app/(protected)/svc/reception/_lib/api.ts
// 백엔드 /api/svc/reception 호출 + zod 경계 검증.
// 조회 SP evdm_SSIASCustRecvQuery(마스터)/evdm_SSIASCustRecvItemQuery(시트) 원본 PascalCase
// 컬럼을 그대로 통과시킨다(백엔드가 EXEC 결과를 매핑 없이 반환 — recipe STEP B-1).
// 쓰기(저장)는 svc-phase2-recipe STEP D 게이트로 실제 미구현 — saveReception은 항상 403을 던진다.

import { z } from "zod";

const strN = z.string().nullable().optional();
const numN = z.union([z.string(), z.number()]).nullable().optional();

// 마스터(evdm_SSIASCustRecvQuery) 핵심 컬럼만 타입 지정, 나머지는 passthrough로 허용
export const receptionMasterSchema = z
  .object({
    RecvSeq: numN,
    RecvNo: strN,
    ASHClass: numN,
    ASMClass: numN,
    ASLClass: numN,
    ASHClassName: strN,
    ASMClassName: strN,
    ASLClassName: strN,
    RecvDate: strN,
    RecvTime: strN,
    RecvDeptName: strN,
    RecvEmpName: strN,
    ReqDate: strN,
    ReqTime: strN,
    ReqName: strN,
    ReqCall: strN,
    DeptName: strN,
    EmpName: strN,
    ChargeTypeName: strN,
    PJTName: strN,
    ItemNo: strN,
    ItemName: strN,
    Spec: strN,
    LotNo: strN,
    SerialNo: strN,
    Remark: strN,
    ASState: numN,
    CustSeq: numN,
    CustName: strN,
    Owner: strN,
    RecvName: strN,
    BizUnitName: strN,
    DVPlaceName: strN,
    DVPlaceAddr: strN,
    Address: strN,
    FinishExpDate: strN,
    DelvConditionName: strN,
    UMGuarantTypeName: strN,
    SMExpKindName: strN,
    AssureDateFr: strN,
    AssureDateTo: strN,
    UseDay: numN,
    ASCheck: strN,
  })
  .passthrough();
export type ReceptionMaster = z.infer<typeof receptionMasterSchema>;

// 시트(evdm_SSIASCustRecvItemQuery) — 완전 14열
export const receptionItemSchema = z
  .object({
    SuffName: strN,
    Hogi: strN,
    WorkOilCapa1: strN,
    WorkOilCapa2: strN,
    WorkPress: strN,
    AccGasPress: strN,
    BHCasPress1: strN,
    BHCasPress2: strN,
    ReliefPress: strN,
    UseTime: strN,
    ZipCD: strN,
    RecvSeq: numN,
    LastUserSeq: numN,
    LastDateTime: strN,
  })
  .passthrough();
export type ReceptionItem = z.infer<typeof receptionItemSchema>;

const responseSchema = z.object({
  data: z.object({
    master: receptionMasterSchema.nullable(),
    items: z.array(receptionItemSchema),
  }),
});

function apiUrl(apiBaseOverride: string | null): string {
  return apiBaseOverride || process.env.NEXT_PUBLIC_API_URL || "";
}

/**
 * 서비스접수 단건 조회 — RecvSeq 필수(원 SP 계약: 목록화면에서 Jump하는 단건 조회 전용,
 * 다른 필터필드는 원 SP에서도 최종 WHERE절 미사용).
 */
export async function fetchReception(
  recvSeq: string,
  apiBase: string | null = null,
): Promise<{ master: ReceptionMaster | null; items: ReceptionItem[] }> {
  const qs = new URLSearchParams();
  if (recvSeq.trim()) qs.set("recvSeq", recvSeq.trim());

  const response = await fetch(
    `${apiUrl(apiBase)}/api/svc/reception${qs.toString() ? `?${qs.toString()}` : ""}`,
    { cache: "no-store" },
  );
  if (!response.ok) throw new Error(`조회 실패 (HTTP ${response.status})`);
  const body: unknown = await response.json();
  return responseSchema.parse(body).data;
}

/**
 * 서비스접수 저장 — 쓰기 게이트 OFF (svc-phase2-recipe STEP D).
 * 백엔드가 항상 403을 반환한다(NET-ZERO 검증 후 별도 개방 예정). 프론트에서도 호출 전
 * 버튼을 비활성화해 실제 호출이 발생하지 않도록 한다 — 이 함수는 향후 개방 대비 스텁이다.
 */
export async function saveReception(
  payload: Record<string, unknown>,
  apiBase: string | null = null,
): Promise<never> {
  const response = await fetch(`${apiUrl(apiBase)}/api/svc/reception/save`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
  });
  throw new Error(`저장 비활성 (HTTP ${response.status})`);
}
