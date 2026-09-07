/** 가상 작업지시번호 사업부 접두어 — 실 ProdPlanNo(AT…/CP…/FE…)와 절대 충돌하지 않도록 V 선행 */
export const VIRT_ORDER_PREFIX: Record<number, string> = {
  2: 'VCP',
  3: 'VFE',
  4: 'VAT',
};

/**
 * 실테이블 매핑(`/map`·`/link-execute`)이 **금지된 사업부** — 사용자 결정 ⑦ (2026-09-06 "CP 잠그자").
 *
 * CP(2) 제관 가상계획(v3: 지시 363·실적 4,420, 2026-09-07)은 **섀도 테이블이 정본**이다. 붐조립(TS43)
 * 실 POP 원장과 겹치는 호기가 있어 실테이블로 이관하면 이중 원장이 되고, 되돌리기(D-6)의 전제
 * "매핑 미실행" 도 깨진다. 환경변수 게이트(POP_VIRT_MAPPING/PLANLINK_WRITE_ENABLED)는 사업부별이
 * 아니라 전역이라 FE/ATT 를 위해 열면 CP 도 같이 열린다 — 그 구멍을 이 상수가 막는다.
 * 목록을 바꾸는 것은 결정 사항이다(회귀 테스트가 정확히 {2} 임을 단언한다).
 */
export const MAP_BLOCKED_FACT_UNITS: ReadonlySet<number> = new Set([2]);

/**
 * 지시 헤더의 FactUnit 으로 매핑 가능 여부를 판정한다 → 차단 사유(string) / 허용(null).
 * 비정상 값(NaN·0·음수 — 헤더 읽기 실패·컬럼 누락)은 **차단**한다. 실패를 통과로 바꾸지 않는다.
 */
export function mapBlockReason(factUnit: number): string | null {
  if (!Number.isInteger(factUnit) || factUnit <= 0) {
    return `가상지시의 사업부(FactUnit=${String(factUnit)})를 판정할 수 없어 매핑을 거부합니다.`;
  }
  if (MAP_BLOCKED_FACT_UNITS.has(factUnit)) {
    const name = VIRT_ORDER_PREFIX[factUnit]?.slice(1) ?? String(factUnit);
    return `${name}(FactUnit=${factUnit}) 가상지시는 실테이블 매핑이 잠겨 있습니다 — 섀도 원장이 정본입니다(사용자 결정 ⑦, 2026-09-06).`;
  }
  return null;
}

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
