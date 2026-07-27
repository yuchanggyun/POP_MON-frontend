import { validateSaveRows } from './save.dto';

describe('validateSaveRows', () => {
  const base = { WorkingTag: 'A', TemplateSeq: 10, ProcTypeSeq: 5, SpecSeq: 3, SpecSerl: 2, ControlNo: '7', SpecDetailName: 'x', SpecDetailNameK: 'y', CHK_YN: '0', Remark: '' };
  it('유효 A행 통과', () => { expect(validateSaveRows([base])).toHaveLength(1); });
  it('빈행(ControlNo 0) 무음 제외', () => { expect(validateSaveRows([{ ...base, ControlNo: '0' }])).toHaveLength(0); });
  it('SpecSerl<=0 신규 무음 제외', () => { expect(validateSaveRows([{ ...base, SpecSerl: 0 }])).toHaveLength(0); });
  it('ProcTypeSeq<=0 제외', () => { expect(validateSaveRows([{ ...base, ProcTypeSeq: 0 }])).toHaveLength(0); });
  it('4키 중복 거부', () => { expect(() => validateSaveRows([base, { ...base, ControlNo: '8' }])).toThrow(); });
  it('WorkingTag 불허값 거부', () => { expect(() => validateSaveRows([{ ...base, WorkingTag: 'X' }])).toThrow(); });
  it('D행은 키만으로 통과(ControlNo 0이어도)', () => { expect(validateSaveRows([{ ...base, WorkingTag: 'D', ControlNo: '0' }])).toHaveLength(1); });
  it('MINDATE 입력값이 출력행에 유지됨', () => { expect(validateSaveRows([{ ...base, MINDATE: '20250101' }])[0].MINDATE).toBe('20250101'); });
});
