import { describe, it, expect } from 'vitest';
import {
  withResultRowKey, blankMergedDisplay, buildShiftAllPayload,
  validateAddDateInput, stripInternalFields, withSelectColumn,
} from './behaviors';

const row = (o: Record<string, unknown> = {}) => ({
  ProdPlanSeq: 100, PoPProcSeq: 900, TemplatProcNo: '1', ProcTypeProcNo: '2',
  ModelName: 'M1', SerialNo: 'S1', ItemNo: 'I1', ItemName: 'N1', TemplateName: 'T1', ProcTypeName: 'P1',
  ...o,
});

describe('화면10 behaviors', () => {
  it('withResultRowKey: 합성키 + idx 유일성', () => {
    const [a, b] = withResultRowKey([row(), row()]);
    expect(a._rowKey).toBe('100_900_1_2_0');
    expect(b._rowKey).toBe('100_900_1_2_1');
  });
  it('blankMergedDisplay: 인접 동일값 6컬럼 blank(원본 비교 기준 — blank된 이전행과 비교 아님)', () => {
    const out = blankMergedDisplay([row(), row(), row({ ModelName: 'M2' })]);
    expect(out[0].ModelName).toBe('M1');
    expect(out[1].ModelName).toBe('');
    expect(out[2].ModelName).toBe('M2');
    expect(out[1].ProdPlanSeq).toBe(100); // 비병합 컬럼 불변
  });
  it('buildShiftAllPayload: 체크행 계획단위 dedupe + 계약 5필드만 방출(프로브 실증 봉투와 문자 동일)', () => {
    const checked = withResultRowKey([row(), row({ TemplatProcNo: '9' }), row({ ProdPlanSeq: 101 })]);
    const { rows, error } = buildShiftAllPayload(checked, 3);
    expect(error).toBeNull();
    expect(rows).toHaveLength(2); // (900,100)×2 → 1 + (900,101)
    expect(rows[0]).toMatchObject({ PoPProcSeq: 900, ProdPlanSeq: 100, AddDate: 3, CompanySeq: 1, WorkingTag: '' });
    expect(Object.keys(rows[0]).sort()).toEqual(
      ['AddDate', 'CompanySeq', 'PoPProcSeq', 'ProdPlanSeq', 'WorkingTag'].sort(),
    ); // ★5필드만 — MergeColumns blank값·Select·ISO 날짜·_rowKey 등 전부 배제
    expect(rows[0]._rowKey).toBeUndefined();
  });
  it('buildShiftAllPayload: AddDate 무효 시 error(0/-61/1.5/366), -60/365 허용', () => {
    expect(buildShiftAllPayload([row()], 0).error).not.toBeNull();
    expect(buildShiftAllPayload([row()], -61).error).not.toBeNull();
    expect(buildShiftAllPayload([row()], -60).error).toBeNull();
    expect(buildShiftAllPayload([row()], 1.5).error).not.toBeNull(); // 정수 아님
    expect(buildShiftAllPayload([row()], 366).error).not.toBeNull(); // 상한 초과
    expect(buildShiftAllPayload([row()], 365).error).toBeNull(); // 상한 허용
  });
  it('validateAddDateInput / stripInternalFields', () => {
    expect(validateAddDateInput(3)).toBeNull();
    expect(stripInternalFields([{ a: 1, _rowKey: 'x' }])[0]._rowKey).toBeUndefined();
  });
  it('withSelectColumn: Select 체크 열이 맨 앞에 추가되고 원본 컬럼 불변', () => {
    const cols = withSelectColumn([{ dataField: 'ProdPlanNo', cellType: 0 }] as never[]);
    expect(cols[0]).toMatchObject({ dataField: 'Select', cellType: 4 });
    expect(cols).toHaveLength(2);
  });
});
