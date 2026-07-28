import { BadRequestException } from '@nestjs/common';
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

/**
 * G1-6 — 수치 입력 상한.
 * 실측(2026-07-28 15:58, ERP-DB-MAIN/EVDM):
 *   EVDM_TPDPOPProcType.ProcTypeSeq → int(10,0)
 *   EVDM_TPDPOPProcTypeItem 의 Serl/ProcNo/ProcSeq/ToProcNo/SMToProcMovQty/BizUnit/WC/TimeUnit
 *                            → int(10,0)  (8필드)
 *   EVDM_TPDPOPProcTypeItem 의 OverLapRate/StdWorkTime/MatCostRate/LabCostRate/EtcCostRate
 *                            → decimal(19,2) (5필드) — 업무 실효 상한 999,999,999.99 적용
 */
describe('proc-type G1-6 — int32 상한 (master)', () => {
  const MAX = 2147483647;
  const m = {
    WorkingTag: 'A',
    ProcTypeSeq: 0,
    ProcTypeName: 'CPT표준',
    Remark: '',
  };

  it('★ProcTypeSeq: 2147483647 통과 / 2147483648 은 400', () => {
    expect(
      validateMasterRows([{ ...m, WorkingTag: 'U', ProcTypeSeq: MAX }])[0]
        .ProcTypeSeq,
    ).toBe(MAX);
    expect(() => validateMasterRows([{ ...m, ProcTypeSeq: MAX + 1 }])).toThrow(
      BadRequestException,
    );
    expect(() => validateMasterRows([{ ...m, ProcTypeSeq: MAX + 1 }])).toThrow(
      /ProcTypeSeq/,
    );
  });

  it('거부는 400(BadRequest)이지 500이 아니다', () => {
    try {
      validateMasterRows([{ ...m, ProcTypeSeq: MAX + 1 }]);
      throw new Error('도달하면 안 된다');
    } catch (e) {
      expect(e).toBeInstanceOf(BadRequestException);
      expect((e as BadRequestException).getStatus()).toBe(400);
    }
  });
});

describe('proc-type G1-6 — int32 상한 (detail 8필드)', () => {
  const MAX = 2147483647;
  const d = {
    WorkingTag: 'A',
    Serl: 0,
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
  const INT_FIELDS = [
    'Serl',
    'ProcNo',
    'ProcSeq',
    'ToProcNo',
    'SMToProcMovQty',
    'BizUnit',
    'WC',
    'TimeUnit',
  ] as const;

  it.each(INT_FIELDS)('★%s: 2147483647 통과 / 2147483648 은 400', (field) => {
    // 경계값은 통과하고 값이 보존된다
    const ok = validateDetailRows([
      { ...d, [field]: MAX },
    ])[0] as unknown as Record<string, unknown>;
    expect(ok[field]).toBe(MAX);
    // 경계+1 은 400 (500 이면 FAIL)
    let caught: unknown;
    try {
      validateDetailRows([{ ...d, [field]: MAX + 1 }]);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(BadRequestException);
    expect((caught as BadRequestException).getStatus()).toBe(400);
    expect((caught as BadRequestException).message).toContain(field);
  });

  it.each(INT_FIELDS)(
    '%s 소수(1.5)는 400 — num() 소수 통과 결함 차단',
    (field) => {
      expect(() => validateDetailRows([{ ...d, [field]: 1.5 }])).toThrow(
        new RegExp(field),
      );
    },
  );
});

describe('proc-type G1-6 — decimal(19,2) 상한 (detail 5필드)', () => {
  const DEC_MAX = 999999999.99;
  const d = {
    WorkingTag: 'A',
    Serl: 0,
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
  const DEC_FIELDS = [
    'OverLapRate',
    'StdWorkTime',
    'MatCostRate',
    'LabCostRate',
    'EtcCostRate',
  ] as const;

  it.each(DEC_FIELDS)('★%s: 999999999.99 통과 / 1000000000 은 400', (field) => {
    const ok = validateDetailRows([
      { ...d, [field]: DEC_MAX },
    ])[0] as unknown as Record<string, unknown>;
    expect(ok[field]).toBe(DEC_MAX);
    let caught: unknown;
    try {
      validateDetailRows([{ ...d, [field]: 1000000000 }]);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(BadRequestException);
    expect((caught as BadRequestException).getStatus()).toBe(400);
    expect((caught as BadRequestException).message).toContain(field);
  });

  it.each(DEC_FIELDS)('%s 소수는 허용한다(decimal 컬럼)', (field) => {
    const out = validateDetailRows([
      { ...d, [field]: 1.25 },
    ])[0] as unknown as Record<string, unknown>;
    expect(out[field]).toBe(1.25);
  });

  it('int 상한 초과값(2147483648)은 decimal 필드에서도 거부된다', () => {
    expect(() =>
      validateDetailRows([{ ...d, StdWorkTime: 2147483648 }]),
    ).toThrow(/StdWorkTime/);
  });

  it('운영 실측 최대값(StdWorkTime 480.00)은 통과한다', () => {
    // 2026-07-28 15:58 ERP-DB-MAIN/EVDM · EVDM_TPDPOPProcTypeItem 700행 MAX(StdWorkTime)=480.00
    expect(
      validateDetailRows([{ ...d, StdWorkTime: 480 }])[0].StdWorkTime,
    ).toBe(480);
  });
});
