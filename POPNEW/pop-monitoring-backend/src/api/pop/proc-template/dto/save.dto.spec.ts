import { validateMasterRows, validateDetailRows } from './save.dto';

describe('proc-template save.dto — master', () => {
  it('A행: TemplateSeq=0 허용, ClassSeq/TemplateName 필수 통과', () => {
    const out = validateMasterRows([
      { WorkingTag: 'A', TemplateSeq: 0, ClassSeq: 1234, ClassName: '중분류', TemplateName: 'T1', Remark: '' },
    ]);
    expect(out[0]).toEqual({
      WorkingTag: 'A',
      TemplateSeq: 0,
      ClassSeq: 1234,
      ClassName: '중분류',
      TemplateName: 'T1',
      Remark: '',
    });
  });

  it('WorkingTag가 A/U/D가 아니면 거부', () => {
    expect(() => validateMasterRows([{ WorkingTag: 'X' }])).toThrow(/WorkingTag/);
  });

  it('U/D는 TemplateSeq>0 필수', () => {
    expect(() =>
      validateMasterRows([{ WorkingTag: 'U', TemplateSeq: 0, ClassSeq: 1, TemplateName: 'T' }]),
    ).toThrow(/TemplateSeq/);
  });

  it('A/U는 TemplateName 1~200자 필수(자연키)', () => {
    expect(() =>
      validateMasterRows([{ WorkingTag: 'A', ClassSeq: 1, TemplateName: '   ' }]),
    ).toThrow(/TemplateName/);
  });

  it('A/U는 ClassSeq>0 필수(PK+NOT NULL 중분류)', () => {
    expect(() =>
      validateMasterRows([{ WorkingTag: 'A', ClassSeq: 0, TemplateName: 'T' }]),
    ).toThrow(/ClassSeq/);
  });

  it('D는 기존키만 있으면 통과(TemplateName/ClassSeq 미검사)', () => {
    const out = validateMasterRows([{ WorkingTag: 'D', TemplateSeq: 7 }]);
    expect(out[0].WorkingTag).toBe('D');
    expect(out[0].TemplateSeq).toBe(7);
  });
});

describe('proc-template save.dto — detail', () => {
  const okRow = {
    WorkingTag: 'A',
    Serl: 0,
    ProcTypeSeq: 55,
    ProcTypeName: '흐름',
    ProcNo: 10,
    IsLastProc: '1',
    ToProcNo: 0,
  };

  it('A행 정상: 4 NOT NULL 컬럼 통과 + IsLastProc 정규화', () => {
    const out = validateDetailRows([{ ...okRow, IsLastProc: '1   ' }]);
    expect(out[0]).toEqual({ ...okRow, IsLastProc: '1' });
  });

  it('IsLastProc는 nchar(200) 패딩 → 트림 후 1만 1, 그 외 0', () => {
    expect(validateDetailRows([{ ...okRow, IsLastProc: '0' }])[0].IsLastProc).toBe('0');
    expect(validateDetailRows([{ ...okRow, IsLastProc: null }])[0].IsLastProc).toBe('0');
  });

  it('U/D는 Serl>0 필수', () => {
    expect(() => validateDetailRows([{ ...okRow, WorkingTag: 'U', Serl: 0 }])).toThrow(/Serl/);
  });

  it('A/U는 ProcTypeSeq>0 필수', () => {
    expect(() => validateDetailRows([{ ...okRow, ProcTypeSeq: 0 }])).toThrow(/ProcTypeSeq/);
  });

  it('A/U는 ProcNo>0 필수', () => {
    expect(() => validateDetailRows([{ ...okRow, ProcNo: 0 }])).toThrow(/ProcNo/);
  });

  it('A/U는 ToProcNo 정수>=0 필수(NOT NULL — 비최종행도 값 필요)', () => {
    expect(() => validateDetailRows([{ ...okRow, ToProcNo: -1 }])).toThrow(/ToProcNo/);
    expect(validateDetailRows([{ ...okRow, ToProcNo: 20 }])[0].ToProcNo).toBe(20);
  });

  it('D는 기존키(Serl)만 있으면 통과', () => {
    const out = validateDetailRows([{ WorkingTag: 'D', Serl: 3 }]);
    expect(out[0].WorkingTag).toBe('D');
  });

  it('배열이 아니면 거부', () => {
    expect(() => validateDetailRows({} as unknown)).toThrow(/배열/);
  });
});
