import { validateShiftAllRows } from './shift.dto';

describe('validateShiftAllRows(화면10 — 교정 계약: 계획단위 dedupe)', () => {
  const row = { PoPProcSeq: 900, ProdPlanSeq: 100, AddDate: 3, ProcSeq: 1 };

  it('통과 + WorkingTag 빈문자열·CompanySeq=1 주입', () => {
    const r = validateShiftAllRows([row]);
    expect(r[0]).toMatchObject({ WorkingTag: '', CompanySeq: 1, AddDate: 3 });
  });

  it('★같은 계획 공정행 3행 → 1행 dedupe(첫 행 유지) — SP 행=계획 계약 복원', () => {
    const r = validateShiftAllRows([row, { ...row, ProcSeq: 2 }, { ...row, ProcSeq: 3 }]);
    expect(r).toHaveLength(1);
    expect(r[0].ProcSeq).toBe(1);
  });

  it('다른 계획 2행은 유지', () => {
    expect(validateShiftAllRows([row, { ...row, ProdPlanSeq: 101 }])).toHaveLength(2);
  });

  it('AddDate=0 거부 / -61 거부 / -60 허용', () => {
    expect(() => validateShiftAllRows([{ ...row, AddDate: 0 }])).toThrow();
    expect(() => validateShiftAllRows([{ ...row, AddDate: -61 }])).toThrow();
    expect(validateShiftAllRows([{ ...row, AddDate: -60 }])).toHaveLength(1);
  });

  it('PoPProcSeq<=0 / ProdPlanSeq<=0 거부', () => {
    expect(() => validateShiftAllRows([{ ...row, PoPProcSeq: 0 }])).toThrow();
    expect(() => validateShiftAllRows([{ ...row, ProdPlanSeq: 0 }])).toThrow();
  });
});
