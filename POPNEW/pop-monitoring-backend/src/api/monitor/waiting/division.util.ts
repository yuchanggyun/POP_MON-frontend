/** 부문 구분 — 위치(ProcLocName) → 제관(fab)/조립(asm). 매칭 실패는 unknown 보존(유실 금지). */
export type Division = 'fab' | 'asm' | 'unknown';

/**
 * 위치명 → 부문 매핑 패턴 (Phase 0 실측 증적 frontend/analysis/waiting-phase0-evidence.md 근거).
 * 근거 없는 패턴 추가 금지 — 실측 위치명에서만 도출한다.
 * 부문 비율: FAB(제관) FU3만 2/30 약 7%, ASM(조립) 3FU 총 18/54 약 33%, unknown(도장/검사/전기/비가동 등) 34/54 약 63%.
 */
export const FAB_NAME_PATTERNS: readonly string[] = ['제관'];
export const ASM_NAME_PATTERNS: readonly string[] = ['조립'];

export const resolveDivision = (procLocName: string): Division => {
  const name = procLocName.trim();
  if (!name) return 'unknown';
  if (FAB_NAME_PATTERNS.some((p) => name.includes(p))) return 'fab';
  if (ASM_NAME_PATTERNS.some((p) => name.includes(p))) return 'asm';
  return 'unknown';
};
