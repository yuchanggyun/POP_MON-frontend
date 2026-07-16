import {
  resolveCompletionMode,
  completionBasisLabel,
} from './lead-time.completion-mode';

describe('lead-time.completion-mode', () => {
  it('CPT(2)는 완성확인 기준', () => {
    expect(resolveCompletionMode(2)).toBe('chkinfo');
  });

  it('특장(3)·AT(4)는 생산입고 기준', () => {
    expect(resolveCompletionMode(3)).toBe('goodin');
    expect(resolveCompletionMode(4)).toBe('goodin');
  });

  it('미등록 사업장은 생산입고 기본', () => {
    expect(resolveCompletionMode(7)).toBe('goodin');
    expect(resolveCompletionMode(1)).toBe('goodin');
  });

  it('라벨 매핑', () => {
    expect(completionBasisLabel('chkinfo')).toBe('완성확인');
    expect(completionBasisLabel('goodin')).toBe('생산입고');
  });
});
