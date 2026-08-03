// behaviors.spec.ts
import { describe, it, expect } from 'vitest';
import { withRowKey, applyDetailCellChange, stampItemKeys } from './behaviors';
describe('화면8 behaviors', () => {
  it('withRowKey: PK 합성', () => {
    const [a] = withRowKey([{ TemplateSeq: 1, POPProcTypeSeq: 2, ProcTypeSeq: 3 }]);
    expect(a._rowKey).toBe('1_2_3');
  });
  it('코드헬프 선택 시 ProcTypeSeq+ProcTypeName 동시 주입', () => {
    const master = [{ seq: 9, name: '공정9' }];
    const out = applyDetailCellChange({ ProcTypeSeq: 0, ProcTypeName: '' }, 'ProcTypeName', 9, master);
    expect(out).toMatchObject({ ProcTypeSeq: 9, ProcTypeName: '공정9' });
  });
  it('stampItemKeys: 부모(POPProcType) 4키 스탬프, 행 자체 필드 보존', () => {
    const parent = { CompanySeq: 1, TemplateSeq: 10, POPProcTypeSeq: 5, POPProcTypeName: 'P' };
    const [row] = stampItemKeys([{ ProcTypeSeq: 7 }], parent);
    expect(row).toMatchObject({ ...parent, ProcTypeSeq: 7 });
  });
});
