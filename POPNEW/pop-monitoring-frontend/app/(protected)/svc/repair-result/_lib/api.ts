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
 * 헤더 입력 — RepairResultWriteRepository(백엔드, Task D1)의 RepairResultHeaderInput과
 * 1:1 대응. workingTag는 이 화면에서 'A'(신규)로 고정한다 — D1 리뷰: 품목 ItemSave의
 * UPDATE 분기('U')는 DataBlock3에 없는 컬럼을 참조해 SQL 에러 위험이 있어 백엔드
 * 컨트롤러가 'A' 외에는 400으로 거부한다.
 */
export type RepairResultHeaderInput = {
  workingTag: 'A';
  recvSeq: number;
  workOrderDate: string;
  empSeq: number;
  itemSeq: number;
  laborCost: number;
  isFinish: string;
  finishDate: string;
  chargeType: number;
  custSeq: number;
  workOrder?: string;
  remark?: string;
  workFrDate?: string;
  workToDate?: string;
  workProgress?: string;
  workResult?: string;
  workDueDate?: string;
};

export type RepairResultItemInput = {
  workingTag: 'A';
  itemSeq: number;
  qty: number;
  price: number;
  curAmt: number;
  curVat: number;
  totalAmt: number;
  umOutType: number;
  whSeq?: number;
};

/**
 * 품목 금액 3필드 자동계산(순수함수) — curAmt=round(qty*price), curVat=round(curAmt*0.1),
 * totalAmt=curAmt+curVat. 화면 그리드가 읽기전용 표시에 사용한다(Client.tsx).
 */
export function computeItemAmounts(
  qty: number,
  price: number,
): { curAmt: number; curVat: number; totalAmt: number } {
  const curAmt = Math.round(qty * price);
  const curVat = Math.round(curAmt * 0.1);
  return { curAmt, curVat, totalAmt: curAmt + curVat };
}

export type RepairResultSaveInput = {
  header: RepairResultHeaderInput;
  items?: RepairResultItemInput[];
};

const saveResponseSchema = z.object({
  data: z.object({
    workProgressSeq: z.number(),
    items: z.array(z.object({ workProgressSerl: z.number() })),
  }),
});

async function extractErrorMessage(r: Response): Promise<string> {
  if (r.status === 403) return '쓰기 비활성 — 이 화면은 현재 조회 전용입니다';
  const j: unknown = await r.json().catch(() => ({}));
  const message =
    typeof j === 'object' && j !== null && 'message' in j && typeof j.message === 'string'
      ? j.message
      : `저장 실패 (HTTP ${r.status})`;
  return message;
}

/**
 * 처리결과 저장 — 화면별 쓰기 게이트(SVC_WRITE_ENABLED_REPAIR_RESULT, 백엔드 Task E1)가
 * OFF인 동안은 항상 403이 온다. 게이트가 열리면(별도 태스크 E2) workProgressSeq/items를
 * 반환한다. userSeq(감사 귀속, FIX2) — page.tsx가 세션에서 읽어 Client → 여기까지 내려온다.
 *
 * ⚠ 총괄 9회차(R-26)로 갱신 — ":3003은 무인증(LAN 신뢰)"은 더 이상 사실이 아니다.
 *   이 엔드포인트에 PopSessionGuard가 붙어 방어 순서가 인증(401) → 게이트(403) → payload(400)로
 *   바뀐다. apiUrl()이 절대 URL이라 교차 출처이므로 `credentials: "include"`가 없으면
 *   pop_sess 쿠키가 안 실려 401로 죽는다.
 *   ※ body의 userSeq는 감사 위조 여지가 남아 있다(세션 유도 전환은 별도 태스크).
 */
export async function submitRepairResult(
  body: RepairResultSaveInput,
  userSeq: number,
): Promise<{ workProgressSeq: number; items: { workProgressSerl: number }[] }> {
  const r = await fetch(`${apiUrl()}/api/svc/repair-result`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include', // pop_sess 쿠키 전송 → PopSessionGuard 통과 (교차 출처 필수)
    body: JSON.stringify({ ...body, userSeq }),
  });
  if (!r.ok) {
    throw new Error(await extractErrorMessage(r));
  }
  const j: unknown = await r.json();
  return saveResponseSchema.parse(j).data;
}
