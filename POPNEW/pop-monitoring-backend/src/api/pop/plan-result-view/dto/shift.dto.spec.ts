import { validateShiftAllRows } from './shift.dto';

describe('validateShiftAllRows(화면10 — 교정 계약: 계획단위 dedupe)', () => {
  const row = { PoPProcSeq: 900, ProdPlanSeq: 100, AddDate: 3, ProcSeq: 1 };

  it('통과 + WorkingTag 빈문자열·CompanySeq=1 주입 + 계약 5필드만 방출(ProcSeq 등 배제)', () => {
    const r = validateShiftAllRows([row]);
    expect(r[0]).toMatchObject({ WorkingTag: '', CompanySeq: 1, AddDate: 3 });
    expect(Object.keys(r[0]).sort()).toEqual(
      ['AddDate', 'CompanySeq', 'PoPProcSeq', 'ProdPlanSeq', 'WorkingTag'].sort(),
    ); // ★5필드만 — 입력의 ProcSeq 등 여분 필드 배제
  });

  it('★같은 계획 공정행 3행 → 1행 dedupe(첫 행 유지) — SP 행=계획 계약 복원', () => {
    const r = validateShiftAllRows([row, { ...row, ProcSeq: 2, AddDate: 5 }, { ...row, ProcSeq: 3, AddDate: 7 }]);
    expect(r).toHaveLength(1);
    expect(r[0].AddDate).toBe(3); // 첫 행(AddDate=3) 유지 — 이후 중복 행은 무음 제외
    expect((r[0] as Record<string, unknown>).ProcSeq).toBeUndefined(); // ★계약 5필드만 — ProcSeq는 배제
  });

  it('다른 계획 2행은 유지', () => {
    expect(validateShiftAllRows([row, { ...row, ProdPlanSeq: 101 }])).toHaveLength(2);
  });

  it('AddDate=0 거부 / -61 거부 / -60 허용', () => {
    expect(() => validateShiftAllRows([{ ...row, AddDate: 0 }])).toThrow();
    expect(() => validateShiftAllRows([{ ...row, AddDate: -61 }])).toThrow();
    expect(validateShiftAllRows([{ ...row, AddDate: -60 }])).toHaveLength(1);
  });

  it('AddDate 정수·상한 강제 — 1.5 거부 / 366 거부 / 365 허용', () => {
    expect(() => validateShiftAllRows([{ ...row, AddDate: 1.5 }])).toThrow();
    expect(() => validateShiftAllRows([{ ...row, AddDate: 366 }])).toThrow();
    expect(validateShiftAllRows([{ ...row, AddDate: 365 }])).toHaveLength(1);
  });

  it('PoPProcSeq<=0 / ProdPlanSeq<=0 거부', () => {
    expect(() => validateShiftAllRows([{ ...row, PoPProcSeq: 0 }])).toThrow();
    expect(() => validateShiftAllRows([{ ...row, ProdPlanSeq: 0 }])).toThrow();
  });

  it('PoPProcSeq/ProdPlanSeq가 숫자가 아니면 전용 메시지로 거부(NaN ≠ <=0 메시지)', () => {
    expect(() => validateShiftAllRows([{ ...row, PoPProcSeq: 'abc' }])).toThrow(/숫자가 아닙니다/);
    expect(() => validateShiftAllRows([{ ...row, ProdPlanSeq: 'xyz' }])).toThrow(/숫자가 아닙니다/);
  });
});
