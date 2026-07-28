import { BadRequestException } from '@nestjs/common';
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

/**
 * G1-6 — 마스터 EVDM_TPDPOPBaseProcess(ProcSeq/FileSeq) · 디테일 EVDM_TPDPOPLocationProc
 * (ProcLocSeq/ProcTypeSeq/LocSeq) 전부 int(precision 10)
 * (2026-07-28 15:58 ERP-DB-MAIN/EVDM 실측). 경계+1 은 400.
 */
describe('base-process G1-6 — int32 상한 (master)', () => {
  const MAX = 2147483647;
  const m = {
    WorkingTag: 'A',
    ProcSeq: 0,
    ProcName: '조립',
    Remark: '',
    FileSeq: 0,
  };

  it('★ProcSeq: 2147483647 통과 / 2147483648 은 400', () => {
    expect(
      validateMasterRows([{ ...m, WorkingTag: 'U', ProcSeq: MAX }])[0].ProcSeq,
    ).toBe(MAX);
    expect(() => validateMasterRows([{ ...m, ProcSeq: MAX + 1 }])).toThrow(
      BadRequestException,
    );
    expect(() => validateMasterRows([{ ...m, ProcSeq: MAX + 1 }])).toThrow(
      /ProcSeq/,
    );
  });

  it('★FileSeq: 2147483647 통과 / 2147483648 은 400 — 종전엔 검사가 전무했다', () => {
    expect(validateMasterRows([{ ...m, FileSeq: MAX }])[0].FileSeq).toBe(MAX);
    expect(() => validateMasterRows([{ ...m, FileSeq: MAX + 1 }])).toThrow(
      /FileSeq/,
    );
  });

  it('FileSeq 소수·NaN 도 400', () => {
    expect(() => validateMasterRows([{ ...m, FileSeq: 1.5 }])).toThrow(
      /FileSeq/,
    );
    expect(() => validateMasterRows([{ ...m, FileSeq: 'abc' }])).toThrow(
      /FileSeq/,
    );
  });

  it('거부는 400(BadRequest)이지 500이 아니다', () => {
    try {
      validateMasterRows([{ ...m, FileSeq: MAX + 1 }]);
      throw new Error('도달하면 안 된다');
    } catch (e) {
      expect(e).toBeInstanceOf(BadRequestException);
      expect((e as BadRequestException).getStatus()).toBe(400);
    }
  });
});

describe('base-process G1-6 — int32 상한 (detail)', () => {
  const MAX = 2147483647;
  const d = {
    WorkingTag: 'A',
    ProcLocSeq: 137,
    ProcTypeSeq: 1601,
    LocSeq: 0,
    IsDefault: '0',
  };

  it('★ProcLocSeq: 2147483647 통과 / 2147483648 은 400', () => {
    expect(validateDetailRows([{ ...d, ProcLocSeq: MAX }])[0].ProcLocSeq).toBe(
      MAX,
    );
    expect(() => validateDetailRows([{ ...d, ProcLocSeq: MAX + 1 }])).toThrow(
      /ProcLocSeq/,
    );
  });

  it('★ProcTypeSeq: 2147483647 통과 / 2147483648 은 400', () => {
    expect(
      validateDetailRows([{ ...d, ProcTypeSeq: MAX }])[0].ProcTypeSeq,
    ).toBe(MAX);
    expect(() => validateDetailRows([{ ...d, ProcTypeSeq: MAX + 1 }])).toThrow(
      /ProcTypeSeq/,
    );
  });

  it('★LocSeq: 2147483647 통과 / 2147483648 은 400 (A행도 검사)', () => {
    expect(
      validateDetailRows([{ ...d, WorkingTag: 'U', LocSeq: MAX }])[0].LocSeq,
    ).toBe(MAX);
    expect(() => validateDetailRows([{ ...d, LocSeq: MAX + 1 }])).toThrow(
      /LocSeq/,
    );
  });

  it('D행은 세 값 미전송 시 종전대로 0으로 정규화된다(회귀 방지)', () => {
    const out = validateDetailRows([{ WorkingTag: 'D', LocSeq: 9 }]);
    expect(out[0].ProcLocSeq).toBe(0);
    expect(out[0].ProcTypeSeq).toBe(0);
    expect(out[0].LocSeq).toBe(9);
  });
});
