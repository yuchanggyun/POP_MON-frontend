import { validateSaveRows } from './save.dto';
describe('validateSaveRows(화면8)', () => {
  const base = { WorkingTag: 'A', TemplateSeq: 10, POPProcTypeSeq: 5, POPProcTypeName: 'P', ProcTypeSeq: 7, ProcTypeName: 'x' };
  it('유효 A행 통과 + CompanySeq=1 주입', () => {
    const r = validateSaveRows([base]); expect(r).toHaveLength(1); expect(r[0].CompanySeq).toBe(1);
  });
  it('빈행(ProcTypeSeq<=0) 무음 제외', () => { expect(validateSaveRows([{ ...base, ProcTypeSeq: 0 }])).toHaveLength(0); });
  it('TemplateSeq<=0 제외(빈행 취급)', () => { expect(validateSaveRows([{ ...base, TemplateSeq: 0 }])).toHaveLength(0); });
  it('배치 내 (TemplateSeq,ProcTypeSeq) 중복 거부(Check 미러, POPProcType 달라도)', () => {
    expect(() => validateSaveRows([base, { ...base, POPProcTypeSeq: 6 }])).toThrow();
  });
  it('WorkingTag 불허값 거부', () => { expect(() => validateSaveRows([{ ...base, WorkingTag: 'X' }])).toThrow(); });
  it('D행 유효키면 통과', () => { expect(validateSaveRows([{ ...base, WorkingTag: 'D' }])).toHaveLength(1); });
});
