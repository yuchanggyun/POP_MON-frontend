import { BadRequestException } from '@nestjs/common';
import { validateSaveRows } from './save-row.dto';

describe('validateSaveRows (loc-proc)', () => {
  const valid = {
    WorkingTag: 'A',
    ProcLocSeq: 137,
    ProcSeq: '3',
    LocSeq: 0,
    IsDefault: '0',
    ProcName: '조립',
    ProcLocName: '도장',
  };

  it('정상 A행 통과 (LocSeq=0 허용 — Check 채번, ProcTypeSeq 0 기본)', () => {
    expect(validateSaveRows([valid])).toEqual([
      {
        WorkingTag: 'A',
        ProcLocSeq: 137,
        ProcSeq: '3',
        ProcTypeSeq: 0,
        LocSeq: 0,
        IsDefault: '0',
        ProcName: '조립',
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

  it('U/D는 LocSeq>0 필수', () => {
    expect(() =>
      validateSaveRows([{ ...valid, WorkingTag: 'U', LocSeq: 0 }]),
    ).toThrow('LocSeq');
    expect(
      validateSaveRows([{ ...valid, WorkingTag: 'D', LocSeq: 55 }])[0].LocSeq,
    ).toBe(55);
  });

  it('A/U는 ProcLocSeq>0 · ProcSeq 비어있지 않음 필수', () => {
    expect(() => validateSaveRows([{ ...valid, ProcLocSeq: 0 }])).toThrow(
      'ProcLocSeq',
    );
    expect(() => validateSaveRows([{ ...valid, ProcSeq: '' }])).toThrow(
      'ProcSeq',
    );
  });

  it('IsDefault 1/0 정규화', () => {
    expect(validateSaveRows([{ ...valid, IsDefault: 1 }])[0].IsDefault).toBe(
      '1',
    );
    expect(validateSaveRows([{ ...valid, IsDefault: '' }])[0].IsDefault).toBe(
      '0',
    );
  });
});

/**
 * G1-6 — EVDM_TPDPOPLocationProc 의 LocSeq/ProcLocSeq 는 int(precision 10)
 * (2026-07-28 15:58 ERP-DB-MAIN/EVDM 실측). 경계+1 은 400.
 */
describe('location-proc-type G1-6 — int32 상한', () => {
  const MAX = 2147483647;
  const base = {
    WorkingTag: 'A',
    ProcLocSeq: 137,
    ProcSeq: '3',
    LocSeq: 0,
    IsDefault: '0',
  };

  it('★ProcLocSeq: 2147483647 통과 / 2147483648 은 400', () => {
    expect(validateSaveRows([{ ...base, ProcLocSeq: MAX }])[0].ProcLocSeq).toBe(
      MAX,
    );
    expect(() => validateSaveRows([{ ...base, ProcLocSeq: MAX + 1 }])).toThrow(
      BadRequestException,
    );
    expect(() => validateSaveRows([{ ...base, ProcLocSeq: MAX + 1 }])).toThrow(
      /ProcLocSeq/,
    );
  });

  it('★LocSeq: 2147483647 통과 / 2147483648 은 400 (A행도 검사)', () => {
    expect(
      validateSaveRows([{ ...base, WorkingTag: 'U', LocSeq: MAX }])[0].LocSeq,
    ).toBe(MAX);
    expect(() => validateSaveRows([{ ...base, LocSeq: MAX + 1 }])).toThrow(
      /LocSeq/,
    );
  });

  it('LocSeq 소수(1.5)는 A행에서도 400 — 종전엔 통과했다', () => {
    expect(() => validateSaveRows([{ ...base, LocSeq: 1.5 }])).toThrow(
      /LocSeq/,
    );
  });

  it('D행은 ProcLocSeq 미전송 시 종전대로 0으로 정규화된다(회귀 방지)', () => {
    const out = validateSaveRows([{ WorkingTag: 'D', LocSeq: 55 }]);
    expect(out[0].ProcLocSeq).toBe(0);
    expect(out[0].LocSeq).toBe(55);
  });

  it('거부는 400(BadRequest)이지 500이 아니다', () => {
    try {
      validateSaveRows([{ ...base, ProcLocSeq: MAX + 1 }]);
      throw new Error('도달하면 안 된다');
    } catch (e) {
      expect(e).toBeInstanceOf(BadRequestException);
      expect((e as BadRequestException).getStatus()).toBe(400);
    }
  });
});
