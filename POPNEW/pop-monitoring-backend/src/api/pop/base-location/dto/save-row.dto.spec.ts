import { validateSaveRows } from './save-row.dto';

describe('validateSaveRows', () => {
  const valid = { WorkingTag: 'A', BizUnit: 2, ProcLocSeq: 0, ProcLocName: '도장' };

  it('정상 A행 통과 (ProcLocSeq=0 허용 — Check 채번)', () => {
    expect(validateSaveRows([valid])).toEqual([
      { WorkingTag: 'A', BizUnit: 2, BizUnitName: '', ProcLocSeq: 0, ProcLocName: '도장' },
    ]);
  });

  it('빈 배열/비배열 거부', () => {
    expect(() => validateSaveRows([])).toThrow();
    expect(() => validateSaveRows('x')).toThrow();
  });

  it('WorkingTag 오류 거부', () => {
    expect(() => validateSaveRows([{ ...valid, WorkingTag: 'Q' }])).toThrow('WorkingTag');
  });

  it('U/D는 ProcLocSeq>0 필수', () => {
    expect(() => validateSaveRows([{ ...valid, WorkingTag: 'U', ProcLocSeq: 0 }])).toThrow('ProcLocSeq');
    expect(validateSaveRows([{ WorkingTag: 'D', BizUnit: 2, ProcLocSeq: 5, ProcLocName: '' }])[0].ProcLocSeq).toBe(5);
  });

  it('A/U는 ProcLocName 필수(공백 불가, 100자 제한)', () => {
    expect(() => validateSaveRows([{ ...valid, ProcLocName: '  ' }])).toThrow('ProcLocName');
    expect(() => validateSaveRows([{ ...valid, ProcLocName: 'x'.repeat(101) }])).toThrow('ProcLocName');
  });

  it('BizUnit 정수>0 필수', () => {
    expect(() => validateSaveRows([{ ...valid, BizUnit: 0 }])).toThrow('BizUnit');
  });
});
