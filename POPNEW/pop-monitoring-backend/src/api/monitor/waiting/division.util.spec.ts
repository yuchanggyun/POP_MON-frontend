import { resolveDivision } from './division.util';

describe('resolveDivision', () => {
  it('제관 계열 위치명 → fab', () => {
    expect(resolveDivision('제관장')).toBe('fab');
    expect(resolveDivision(' FE 제관 1공장 ')).toBe('fab');
  });
  it('조립 계열 위치명 → asm', () => {
    expect(resolveDivision('파워셀 조립')).toBe('asm');
    expect(resolveDivision('사상장')).toBe('unknown');
    expect(resolveDivision('세척장')).toBe('unknown');
    expect(resolveDivision('브라켓 조립')).toBe('asm');
  });
  it('빈값/미등록 위치명 → unknown (유실 금지 — 기타 그룹 표시용)', () => {
    expect(resolveDivision('')).toBe('unknown');
    expect(resolveDivision('   ')).toBe('unknown');
    expect(resolveDivision('완전히모르는위치')).toBe('unknown');
  });
});
