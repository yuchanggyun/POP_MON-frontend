/** 가상 작업지시번호 사업부 접두어 — 실 ProdPlanNo(AT…/CP…/FE…)와 절대 충돌하지 않도록 V 선행 */
export const VIRT_ORDER_PREFIX: Record<number, string> = {
  2: 'VCP',
  3: 'VFE',
  4: 'VAT',
};

export function buildVirtOrderNo(
  factUnit: number,
  yyyymmdd: string,
  seq: number,
): string {
  const prefix = VIRT_ORDER_PREFIX[factUnit];
  if (!prefix) throw new Error(`미지원 사업부: ${factUnit}`);
  return `${prefix}${yyyymmdd}${String(seq).padStart(4, '0')}`;
}

const LUNCH_START = 12 * 60;
const LUNCH_END = 13 * 60;

function hhmmToMin(hhmm: string): number {
  return Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(2, 4));
}

/** 근무 분 계산 — 점심(12:00~13:00) 교차 구간만큼 차감 (원화면 시간수정 팝업 규칙) */
export function calcTotalWorkingMinutes(
  hhmmFr: string,
  hhmmTo: string,
): number {
  const fr = hhmmToMin(hhmmFr);
  const to = hhmmToMin(hhmmTo);
  if (to <= fr) return 0;
  const lunchOverlap = Math.max(
    0,
    Math.min(to, LUNCH_END) - Math.max(fr, LUNCH_START),
  );
  return to - fr - lunchOverlap;
}

export interface ProcKey {
  ProcTypeSeq: number;
  ProcSeq: number;
}

/** 매핑 사전판정 — 가상 실적 공정 전량이 실계획 전개행에 존재해야 fullMatch */
export function judgeProcMatch(
  virtProcs: ProcKey[],
  planProcs: ProcKey[],
): { fullMatch: boolean; missing: ProcKey[] } {
  const planSet = new Set(
    planProcs.map((p) => `${p.ProcTypeSeq}:${p.ProcSeq}`),
  );
  const missing = virtProcs.filter(
    (v) => !planSet.has(`${v.ProcTypeSeq}:${v.ProcSeq}`),
  );
  return { fullMatch: missing.length === 0, missing };
}
