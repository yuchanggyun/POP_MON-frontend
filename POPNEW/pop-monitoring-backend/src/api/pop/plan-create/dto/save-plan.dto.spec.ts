import { validateSavePlanRows } from './save-plan.dto';

describe('validateSavePlanRows(화면9 개별저장 — 계획 단위 all-or-nothing)', () => {
  const newRow = {
    WorkingTag: 'A', PoPProcSeq: 0, PoPProcSerl: 0, ProdPlanSeq: 100, TemplateSeq: 5,
    ProcTypeSeq: 7, ProcSeq: 3, ProcName: '용접', ProcLocSeq: 2,
    SrtDate: '20260803', SrtTime: '0800', EndDate: '20260803', EndTime: '1700',
  };
  const oldRow = { ...newRow, WorkingTag: 'U', PoPProcSeq: 900, PoPProcSerl: 1 };
  it('전행 A 통과 + CompanySeq=1 주입', () => {
    const r = validateSavePlanRows([newRow, { ...newRow, ProcSeq: 4 }]);
    expect(r).toHaveLength(2); expect(r[0].CompanySeq).toBe(1);
  });
  it('전행 U(동일 PoPProcSeq) 통과', () => {
    expect(validateSavePlanRows([oldRow, { ...oldRow, PoPProcSerl: 2 }])).toHaveLength(2);
  });
  it('A+U 혼합 거부(계획 단위 all-or-nothing)', () => {
    expect(() => validateSavePlanRows([newRow, oldRow])).toThrow();
  });
  it('U인데 PoPProcSeq 불일치 거부(두 계획 혼입)', () => {
    expect(() => validateSavePlanRows([oldRow, { ...oldRow, PoPProcSeq: 901 }])).toThrow();
  });
  it('그룹헤더(ProcTypeSeq=0) 무음 제외(서버 Check DELETE 재현)', () => {
    expect(validateSavePlanRows([newRow, { ...newRow, ProcTypeSeq: 0 }])).toHaveLength(1);
  });
  it('ProdPlanSeq<=0 거부', () => {
    expect(() => validateSavePlanRows([{ ...newRow, ProdPlanSeq: 0 }])).toThrow();
  });
  it('SrtDate 8자리 아님 거부', () => {
    expect(() => validateSavePlanRows([{ ...newRow, SrtDate: '2026-08-03' }])).toThrow();
  });
  it('WorkingTag D 거부(개별저장은 A/U만 — 삭제는 deleteAll)', () => {
    expect(() => validateSavePlanRows([{ ...oldRow, WorkingTag: 'D' }])).toThrow();
  });
});
