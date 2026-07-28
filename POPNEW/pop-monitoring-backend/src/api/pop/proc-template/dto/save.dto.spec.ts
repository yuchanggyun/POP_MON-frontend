import { BadRequestException } from '@nestjs/common';
import { validateMasterRows, validateDetailRows } from './save.dto';

describe('proc-template save.dto — master', () => {
  it('A행: TemplateSeq=0 허용, ClassSeq/TemplateName 필수 통과', () => {
    const out = validateMasterRows([
      {
        WorkingTag: 'A',
        TemplateSeq: 0,
        ClassSeq: 1234,
        ClassName: '중분류',
        TemplateName: 'T1',
        Remark: '',
      },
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
    expect(() => validateMasterRows([{ WorkingTag: 'X' }])).toThrow(
      /WorkingTag/,
    );
  });

  it('U/D는 TemplateSeq>0 필수', () => {
    expect(() =>
      validateMasterRows([
        { WorkingTag: 'U', TemplateSeq: 0, ClassSeq: 1, TemplateName: 'T' },
      ]),
    ).toThrow(/TemplateSeq/);
  });

  it('A/U는 TemplateName 1~200자 필수(자연키)', () => {
    expect(() =>
      validateMasterRows([
        { WorkingTag: 'A', ClassSeq: 1, TemplateName: '   ' },
      ]),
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
    expect(
      validateDetailRows([{ ...okRow, IsLastProc: '0' }])[0].IsLastProc,
    ).toBe('0');
    expect(
      validateDetailRows([{ ...okRow, IsLastProc: null }])[0].IsLastProc,
    ).toBe('0');
  });

  it('U/D는 Serl>0 필수', () => {
    expect(() =>
      validateDetailRows([{ ...okRow, WorkingTag: 'U', Serl: 0 }]),
    ).toThrow(/Serl/);
  });

  it('A/U는 ProcTypeSeq>0 필수', () => {
    expect(() => validateDetailRows([{ ...okRow, ProcTypeSeq: 0 }])).toThrow(
      /ProcTypeSeq/,
    );
  });

  it('A/U는 ProcNo>0 필수', () => {
    expect(() => validateDetailRows([{ ...okRow, ProcNo: 0 }])).toThrow(
      /ProcNo/,
    );
  });

  it('A/U는 ToProcNo 정수>=0 필수(NOT NULL — 비최종행도 값 필요)', () => {
    expect(() => validateDetailRows([{ ...okRow, ToProcNo: -1 }])).toThrow(
      /ToProcNo/,
    );
    expect(validateDetailRows([{ ...okRow, ToProcNo: 20 }])[0].ToProcNo).toBe(
      20,
    );
  });

  it('D는 기존키(Serl)만 있으면 통과', () => {
    const out = validateDetailRows([{ WorkingTag: 'D', Serl: 3 }]);
    expect(out[0].WorkingTag).toBe('D');
  });

  it('배열이 아니면 거부', () => {
    expect(() => validateDetailRows({} as unknown)).toThrow(/배열/);
  });
});

/**
 * G1-6 — EVDM_TPDPOPTemplate(TemplateSeq/ClassSeq) · EVDM_TPDPOPTemplateItem
 * (Serl/ProcTypeSeq/ProcNo/ToProcNo) 전부 int(precision 10)
 * (2026-07-28 15:58 ERP-DB-MAIN/EVDM 실측). 경계+1 은 400.
 */
describe('proc-template G1-6 — int32 상한 (master)', () => {
  const MAX = 2147483647;
  const m = {
    WorkingTag: 'A',
    TemplateSeq: 0,
    ClassSeq: 1234,
    TemplateName: 'T1',
  };

  it('★TemplateSeq: 2147483647 통과 / 2147483648 은 400', () => {
    expect(
      validateMasterRows([{ ...m, WorkingTag: 'U', TemplateSeq: MAX }])[0]
        .TemplateSeq,
    ).toBe(MAX);
    expect(() => validateMasterRows([{ ...m, TemplateSeq: MAX + 1 }])).toThrow(
      BadRequestException,
    );
    expect(() => validateMasterRows([{ ...m, TemplateSeq: MAX + 1 }])).toThrow(
      /TemplateSeq/,
    );
  });

  it('★ClassSeq: 2147483647 통과 / 2147483648 은 400', () => {
    expect(validateMasterRows([{ ...m, ClassSeq: MAX }])[0].ClassSeq).toBe(MAX);
    expect(() => validateMasterRows([{ ...m, ClassSeq: MAX + 1 }])).toThrow(
      /ClassSeq/,
    );
  });

  it('ClassSeq 소수(1.5)는 400 — num() 소수 통과 결함 차단', () => {
    expect(() => validateMasterRows([{ ...m, ClassSeq: 1.5 }])).toThrow(
      /ClassSeq/,
    );
  });

  it('거부는 400(BadRequest)이지 500이 아니다', () => {
    try {
      validateMasterRows([{ ...m, ClassSeq: MAX + 1 }]);
      throw new Error('도달하면 안 된다');
    } catch (e) {
      expect(e).toBeInstanceOf(BadRequestException);
      expect((e as BadRequestException).getStatus()).toBe(400);
    }
  });
});

describe('proc-template G1-6 — int32 상한 (detail 4필드)', () => {
  const MAX = 2147483647;
  const d = {
    WorkingTag: 'A',
    Serl: 0,
    ProcTypeSeq: 55,
    ProcTypeName: '흐름',
    ProcNo: 10,
    IsLastProc: '1',
    ToProcNo: 0,
  };
  const INT_FIELDS = ['Serl', 'ProcTypeSeq', 'ProcNo', 'ToProcNo'] as const;

  it.each(INT_FIELDS)('★%s: 2147483647 통과 / 2147483648 은 400', (field) => {
    const ok = validateDetailRows([
      { ...d, [field]: MAX },
    ])[0] as unknown as Record<string, unknown>;
    expect(ok[field]).toBe(MAX);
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

  it('D행은 미전송 필드가 종전대로 0으로 정규화된다(회귀 방지)', () => {
    const out = validateDetailRows([{ WorkingTag: 'D', Serl: 3 }])[0];
    expect(out.ProcTypeSeq).toBe(0);
    expect(out.ProcNo).toBe(0);
    expect(out.ToProcNo).toBe(0);
  });
});
