import { validateSaveRows } from './save-row.dto';

describe('validateSaveRows (loc-proc)', () => {
  const valid = { WorkingTag: 'A', ProcLocSeq: 137, ProcSeq: '3', LocSeq: 0, IsDefault: '0', ProcName: '조립', ProcLocName: '도장' };

  it('정상 A행 통과 (LocSeq=0 허용 — Check 채번, ProcTypeSeq 0 기본)', () => {
    expect(validateSaveRows([valid])).toEqual([
      { WorkingTag: 'A', ProcLocSeq: 137, ProcSeq: '3', ProcTypeSeq: 0, LocSeq: 0, IsDefault: '0', ProcName: '조립', ProcLocName: '도장' },
    ]);
  });

  it('빈 배열/비배열 거부', () => {
    expect(() => validateSaveRows([])).toThrow();
    expect(() => validateSaveRows('x')).toThrow();
  });

  it('WorkingTag 오류 거부', () => {
    expect(() => validateSaveRows([{ ...valid, WorkingTag: 'Q' }])).toThrow('WorkingTag');
  });

  it('U/D는 LocSeq>0 필수', () => {
    expect(() => validateSaveRows([{ ...valid, WorkingTag: 'U', LocSeq: 0 }])).toThrow('LocSeq');
    expect(validateSaveRows([{ ...valid, WorkingTag: 'D', LocSeq: 55 }])[0].LocSeq).toBe(55);
  });

  it('A/U는 ProcLocSeq>0 · ProcSeq 비어있지 않음 필수', () => {
    expect(() => validateSaveRows([{ ...valid, ProcLocSeq: 0 }])).toThrow('ProcLocSeq');
    expect(() => validateSaveRows([{ ...valid, ProcSeq: '' }])).toThrow('ProcSeq');
  });

  it('IsDefault 1/0 정규화', () => {
    expect(validateSaveRows([{ ...valid, IsDefault: 1 }])[0].IsDefault).toBe('1');
    expect(validateSaveRows([{ ...valid, IsDefault: '' }])[0].IsDefault).toBe('0');
  });
});
