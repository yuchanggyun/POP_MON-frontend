import { validateBatchRows } from './batch.dto';

describe('validateBatchRows(화면9 일괄저장/일괄삭제 — DataBlock1)', () => {
  const newRow = { PoPProcSeq: 0, ProdPlanSeq: 100, TemplateSeq: 5, ProcSrtDate: '20260803' };
  const oldRow = { ...newRow, PoPProcSeq: 900 };
  it("mode 'A': 신규행 통과 + WorkingTag/CompanySeq 주입", () => {
    const r = validateBatchRows([newRow], 'A');
    expect(r[0]).toMatchObject({ WorkingTag: 'A', CompanySeq: 1, TemplateSeq: 5 });
  });
  it("mode 'A': 기존계획(PoPProcSeq>0) 행 거부 — AllSave U-무시의 명시화(결정 #3)", () => {
    expect(() => validateBatchRows([oldRow], 'A')).toThrow(/기존 계획/);
  });
  it("mode 'A': TemplateSeq<=0 거부(mtd13_exec2 재현)", () => {
    expect(() => validateBatchRows([{ ...newRow, TemplateSeq: 0 }], 'A')).toThrow();
  });
  it("mode 'A': ProcSrtDate 8자리 아님 거부", () => {
    expect(() => validateBatchRows([{ ...newRow, ProcSrtDate: '' }], 'A')).toThrow();
  });
  it("mode 'D': 기존계획 행 통과(WorkingTag D 주입), 신규행(PoPProcSeq=0) 거부", () => {
    expect(validateBatchRows([oldRow], 'D')[0].WorkingTag).toBe('D');
    expect(() => validateBatchRows([newRow], 'D')).toThrow();
  });
  it('ProdPlanSeq<=0 거부', () => {
    expect(() => validateBatchRows([{ ...newRow, ProdPlanSeq: 0 }], 'A')).toThrow();
  });
});
