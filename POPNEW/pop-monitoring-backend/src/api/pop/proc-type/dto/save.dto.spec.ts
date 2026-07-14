import { validateMasterRows, validateDetailRows } from './save.dto';

describe('validateMasterRows', () => {
  const v = {
    WorkingTag: 'A',
    ProcTypeSeq: 0,
    ProcTypeName: 'CPT표준',
    Remark: '',
  };
  it('A행 통과', () => {
    expect(validateMasterRows([v])[0].ProcTypeName).toBe('CPT표준');
  });
  it('A/U ProcTypeName 필수', () => {
    expect(() => validateMasterRows([{ ...v, ProcTypeName: ' ' }])).toThrow(
      'ProcTypeName',
    );
  });
  it('ProcTypeName 200자 초과 거부', () => {
    expect(() =>
      validateMasterRows([{ ...v, ProcTypeName: 'x'.repeat(201) }]),
    ).toThrow('ProcTypeName');
  });
  it('U/D ProcTypeSeq>0', () => {
    expect(() =>
      validateMasterRows([{ ...v, WorkingTag: 'U', ProcTypeSeq: 0 }]),
    ).toThrow('ProcTypeSeq');
  });
  it('D는 ProcTypeName 미검사(기존키만)', () => {
    expect(
      validateMasterRows([
        { WorkingTag: 'D', ProcTypeSeq: 9, ProcTypeName: '', Remark: '' },
      ])[0].ProcTypeSeq,
    ).toBe(9);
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
    ProcNo: 1,
    ProcSeq: 1601,
    ProcName: '조립',
    IsProcQC: '0',
    IsLastProc: '1',
    IsBNProc: '0',
    IsCriticalPath: '0',
    OverLapRate: 0,
    ToProcNo: 0,
    SMToProcMovQty: 0,
    BizUnit: 3,
    WC: 0,
    TimeUnit: 6050,
    StdWorkTime: 1,
  };
  it('A행 통과', () => {
    expect(validateDetailRows([v])[0].BizUnit).toBe(3);
  });
  it('A/U BizUnit>0(FactUnit) 필수', () => {
    expect(() => validateDetailRows([{ ...v, BizUnit: 0 }])).toThrow('BizUnit');
  });
  it('A/U TimeUnit>0 필수', () => {
    expect(() => validateDetailRows([{ ...v, TimeUnit: 0 }])).toThrow(
      'TimeUnit',
    );
  });
  it('A/U ProcSeq>0(공정 선택)', () => {
    expect(() => validateDetailRows([{ ...v, ProcSeq: 0 }])).toThrow('ProcSeq');
  });
  it('A/U ProcNo 유효(>0)', () => {
    expect(() => validateDetailRows([{ ...v, ProcNo: 0 }])).toThrow('ProcNo');
  });
  it('IsLastProc 1/0 정규화(숫자 입력)', () => {
    expect(validateDetailRows([{ ...v, IsLastProc: 1 }])[0].IsLastProc).toBe(
      '1',
    );
  });
  it('Is* 패딩/공백 정규화 → 0', () => {
    const r = validateDetailRows([{ ...v, IsProcQC: '  ', IsBNProc: 'x' }])[0];
    expect(r.IsProcQC).toBe('0');
    expect(r.IsBNProc).toBe('0');
  });
  it('숫자필드 NaN→0 강제', () => {
    const r = validateDetailRows([
      { ...v, OverLapRate: 'abc', StdWorkTime: undefined },
    ])[0];
    expect(r.OverLapRate).toBe(0);
    expect(r.StdWorkTime).toBe(0);
  });
  it('U/D는 Serl>0(기존키)', () => {
    expect(() =>
      validateDetailRows([{ ...v, WorkingTag: 'U', Serl: 0 }]),
    ).toThrow('Serl');
  });
  it('D는 자원필수값 미검사(기존키 Serl만)', () => {
    expect(
      validateDetailRows([
        { WorkingTag: 'D', Serl: 5, ProcNo: 0, BizUnit: 0 },
      ])[0].Serl,
    ).toBe(5);
  });
});
