// behaviors.spec.ts
import { describe, it, expect } from 'vitest';
import { withRowKey, applyDetailCellChange, stampItemKeys } from './behaviors';
describe('화면7 behaviors', () => {
  it('withRowKey: 4키 합성 유니크', () => {
    const [a] = withRowKey([{ TemplateSeq: 1, ProcTypeSeq: 2, SpecSeq: 3, SpecSerl: 4 }]);
    expect(a._rowKey).toBe('1_2_3_4');
  });
  it('코드헬프 선택 시 4컬럼 동시 주입', () => {
    const specDetail = [{ SpecSerl: 9, ControlNo: 'C9', SpecDetailName: '명칭9', SpecDetailNameK: '약칭9' }];
    const out = applyDetailCellChange({ SpecSerl: 0, ControlNo: '0' }, 'SpecDetailNameK', 9, specDetail);
    expect(out).toMatchObject({ SpecSerl: 9, ControlNo: 'C9', SpecDetailName: '명칭9', SpecDetailNameK: '약칭9' });
  });
  it('stampItemKeys: 부모 6키를 전 행에 스탬프', () => {
    const parent = { BizUnit: 1, SpecSeq: 3, TemplateSeq: 10, ProcTypeSeq: 5, ProcTypeName: 'P', MINDATE: '1' };
    const [row] = stampItemKeys([{ SpecSerl: 2 }], parent);
    expect(row).toMatchObject({ ...parent, SpecSerl: 2 });
  });
});
