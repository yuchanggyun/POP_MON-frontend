import { validateMasterRows, validateDetailRows } from './save.dto';

describe('validateMasterRows', () => {
  const v = {
    WorkingTag: 'A',
    ProcSeq: 0,
    ProcName: '조립',
    Remark: '',
    FileSeq: 0,
  };
  it('A행 통과(ProcSeq=0 채번)', () => {
    expect(validateMasterRows([v])[0]).toEqual({
      WorkingTag: 'A',
      ProcSeq: 0,
      ProcName: '조립',
      Remark: '',
      FileSeq: 0,
      FileName: '',
    });
  });
  it('FileName 통과(U가 FileName을 널로 덮지 않도록) + 누락 시 빈문자 기본', () => {
    expect(
      validateMasterRows([
        { ...v, WorkingTag: 'U', ProcSeq: 7, FileName: '도면.pdf' },
      ])[0].FileName,
    ).toBe('도면.pdf');
    // FileName 미지정 → '' 기본
    expect(validateMasterRows([v])[0].FileName).toBe('');
  });
  it('A/U는 ProcName 필수', () => {
    expect(() => validateMasterRows([{ ...v, ProcName: ' ' }])).toThrow(
      'ProcName',
    );
  });
  it('U/D는 ProcSeq>0', () => {
    expect(() =>
      validateMasterRows([{ ...v, WorkingTag: 'U', ProcSeq: 0 }]),
    ).toThrow('ProcSeq');
  });
  it('WorkingTag 검증', () => {
    expect(() => validateMasterRows([{ ...v, WorkingTag: 'Q' }])).toThrow(
      'WorkingTag',
    );
  });
});

describe('validateDetailRows', () => {
  const v = {
    WorkingTag: 'A',
    ProcLocSeq: 137,
    ProcTypeSeq: 1601,
    LocSeq: 0,
    IsDefault: '0',
    ProcLocName: '도장',
    ProcTypeName: 'FE비가동',
  };
  it('A행 통과(ProcTypeSeq>0 필수 충족)', () => {
    expect(validateDetailRows([v])[0].ProcTypeSeq).toBe(1601);
  });
  it('A/U는 ProcTypeSeq>0 필수(원본 Check + NOT NULL/PK)', () => {
    expect(() => validateDetailRows([{ ...v, ProcTypeSeq: 0 }])).toThrow(
      'ProcTypeSeq',
    );
  });
  it('A/U는 ProcLocSeq>0', () => {
    expect(() => validateDetailRows([{ ...v, ProcLocSeq: 0 }])).toThrow(
      'ProcLocSeq',
    );
  });
  it('U/D는 LocSeq>0', () => {
    expect(() =>
      validateDetailRows([{ ...v, WorkingTag: 'U', LocSeq: 0 }]),
    ).toThrow('LocSeq');
  });
  it('IsDefault 1/0 정규화', () => {
    expect(validateDetailRows([{ ...v, IsDefault: 1 }])[0].IsDefault).toBe('1');
  });
});
