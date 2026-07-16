/**
 * 사업장별 완성 정의 (2026-07-16 설계, 실측 근거).
 * CPT(2)=완성확인 안정 적재 / AT(4)·특장(3)=완성확인 미적재 → 생산입고일 대체.
 * 미등록 사업장은 생산입고 기본 (완성확인이 예외적).
 */
export type CompletionMode = 'chkinfo' | 'goodin';

const MODE_BY_FACT_UNIT: Readonly<Record<number, CompletionMode>> = {
  2: 'chkinfo',
  3: 'goodin',
  4: 'goodin',
};

export function resolveCompletionMode(factUnit: number): CompletionMode {
  return MODE_BY_FACT_UNIT[factUnit] ?? 'goodin';
}

export function completionBasisLabel(mode: CompletionMode): string {
  return mode === 'chkinfo' ? '완성확인' : '생산입고';
}
