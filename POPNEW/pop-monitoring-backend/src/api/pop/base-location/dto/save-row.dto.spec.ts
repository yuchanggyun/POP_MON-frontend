import { BadRequestException } from '@nestjs/common';
import { validateSaveRows } from './save-row.dto';

describe('validateSaveRows', () => {
  const valid = {
    WorkingTag: 'A',
    BizUnit: 2,
    ProcLocSeq: 0,
    ProcLocName: '도장',
  };

  it('정상 A행 통과 (ProcLocSeq=0 허용 — Check 채번)', () => {
    expect(validateSaveRows([valid])).toEqual([
      {
        WorkingTag: 'A',
        BizUnit: 2,
        BizUnitName: '',
        ProcLocSeq: 0,
        ProcLocName: '도장',
      },
    ]);
  });

  it('빈 배열/비배열 거부', () => {
    expect(() => validateSaveRows([])).toThrow();
    expect(() => validateSaveRows('x')).toThrow();
  });

  it('WorkingTag 오류 거부', () => {
    expect(() => validateSaveRows([{ ...valid, WorkingTag: 'Q' }])).toThrow(
      'WorkingTag',
    );
  });

  it('U/D는 ProcLocSeq>0 필수', () => {
    expect(() =>
      validateSaveRows([{ ...valid, WorkingTag: 'U', ProcLocSeq: 0 }]),
    ).toThrow('ProcLocSeq');
    expect(
      validateSaveRows([
        { WorkingTag: 'D', BizUnit: 2, ProcLocSeq: 5, ProcLocName: '' },
      ])[0].ProcLocSeq,
    ).toBe(5);
  });

  it('A/U는 ProcLocName 필수(공백 불가, 100자 제한)', () => {
    expect(() => validateSaveRows([{ ...valid, ProcLocName: '  ' }])).toThrow(
      'ProcLocName',
    );
    expect(() =>
      validateSaveRows([{ ...valid, ProcLocName: 'x'.repeat(101) }]),
    ).toThrow('ProcLocName');
  });

  it('BizUnit 정수>0 필수', () => {
    expect(() => validateSaveRows([{ ...valid, BizUnit: 0 }])).toThrow(
      'BizUnit',
    );
  });
});

/**
 * G1-6 — 수치 입력 상한. 대상 테이블 EVDM_TPDPOPLocation 의 BizUnit/ProcLocSeq 는
 * 둘 다 int(precision 10) (2026-07-28 15:58 ERP-DB-MAIN/EVDM 실측).
 * 경계 2147483647 은 통과, 경계+1 2147483648 은 400 이어야 한다(500이면 FAIL).
 */
describe('base-location G1-6 — int32 상한', () => {
  const MAX = 2147483647;
  const base = {
    WorkingTag: 'A',
    BizUnit: 2,
    ProcLocSeq: 0,
    ProcLocName: '도장',
  };

  it('★BizUnit: 2147483647 통과 / 2147483648 은 400', () => {
    expect(validateSaveRows([{ ...base, BizUnit: MAX }])[0].BizUnit).toBe(MAX);
    expect(() => validateSaveRows([{ ...base, BizUnit: MAX + 1 }])).toThrow(
      BadRequestException,
    );
    expect(() => validateSaveRows([{ ...base, BizUnit: MAX + 1 }])).toThrow(
      /BizUnit/,
    );
  });

  it('★ProcLocSeq: 2147483647 통과 / 2147483648 은 400 (A행도 검사)', () => {
    expect(
      validateSaveRows([{ ...base, WorkingTag: 'U', ProcLocSeq: MAX }])[0]
        .ProcLocSeq,
    ).toBe(MAX);
    expect(() => validateSaveRows([{ ...base, ProcLocSeq: MAX + 1 }])).toThrow(
      BadRequestException,
    );
    expect(() => validateSaveRows([{ ...base, ProcLocSeq: MAX + 1 }])).toThrow(
      /ProcLocSeq/,
    );
  });

  it('ProcLocSeq 소수(1.5)는 A행에서도 400 — 종전엔 통과했다', () => {
    expect(() => validateSaveRows([{ ...base, ProcLocSeq: 1.5 }])).toThrow(
      /ProcLocSeq/,
    );
  });

  it('ProcLocSeq NaN(문자열 입력)은 400 — 종전엔 NaN 이 봉투로 흘렀다', () => {
    expect(() => validateSaveRows([{ ...base, ProcLocSeq: 'abc' }])).toThrow(
      /ProcLocSeq/,
    );
  });

  it('거부는 400(BadRequest)이지 500이 아니다', () => {
    try {
      validateSaveRows([{ ...base, BizUnit: MAX + 1 }]);
      throw new Error('도달하면 안 된다');
    } catch (e) {
      expect(e).toBeInstanceOf(BadRequestException);
      expect((e as BadRequestException).getStatus()).toBe(400);
    }
  });
});
