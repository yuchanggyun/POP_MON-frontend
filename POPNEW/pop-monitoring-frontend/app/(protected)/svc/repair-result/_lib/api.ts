// app/(protected)/svc/repair-result/_lib/api.ts
// 백엔드 /api/svc/repair-result 호출 + zod 경계 검증 (repair-result-inquiry 관용구).
// 원화면 FrmSIASCustRepairResult_evdm (PgmSeq 2003316, 서비스정비처리결과)
// 조회 SP evdm_SSIASCustWorkOrderResultQuery 최종 SELECT 컬럼(30열) 반영.

import { z } from 'zod';

export const repairResultRowSchema = z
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
export type RepairResultRow = z.infer<typeof repairResultRowSchema>;

const responseSchema = z.object({
  data: z.object({
    total: z.number(),
    rows: z.array(repairResultRowSchema),
  }),
});

function apiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? '';
}

/** 조회 — RecvSeq 필수(SP 유일 입력필터). 미지정이면 SP가 0건 반환하므로 호출 전 검증할 것. */
export async function fetchRepairResult(
  recvSeq: number,
): Promise<{ total: number; rows: RepairResultRow[] }> {
  const qs = new URLSearchParams({ recvSeq: String(recvSeq) });
  const r = await fetch(`${apiUrl()}/api/svc/repair-result?${qs.toString()}`, {
    cache: 'no-store',
  });
  if (!r.ok) throw new Error(`조회 실패 (HTTP ${r.status})`);
  const body: unknown = await r.json();
  return responseSchema.parse(body).data;
}

/**
 * 처리결과 저장 시도 — STEP D 쓰기 게이트.
 * 백엔드가 항상 403(ForbiddenException)을 던지도록 배선되어 있다
 * (SVC_WRITE_ENABLED 미설정 + 채번 소스 미확인, discovery §11).
 * 이 함수는 게이트 배선을 프론트에서 실증하기 위한 것 — 성공 응답을 기대하지 않는다.
 */
export async function submitRepairResult(body: Record<string, unknown>): Promise<never> {
  const r = await fetch(`${apiUrl()}/api/svc/repair-result`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const j: unknown = await r.json().catch(() => ({}));
  const message =
    typeof j === 'object' && j !== null && 'message' in j && typeof j.message === 'string'
      ? j.message
      : `저장 실패 (HTTP ${r.status})`;
  throw new Error(message);
}
