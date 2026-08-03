import { describe, it, expect } from 'vitest';
import {
  isExistingPlan, isGroupHeader, withDetailRowKey, buildSavePlanPayload,
  buildBatchPayload, cascadeCheckKeys, validateAddDateInput, previewReady,
  buildShiftAllPayload,
} from './behaviors';

const master = { ProdPlanSeq: 100, PoPProcSeq: 0, TemplateSeq: 5, ItemClassSeq: 9, ModelSeq: 3, SerialNo: 'SN', ProcSrtDate: '20260803' };
const masterOld = { ...master, PoPProcSeq: 900 };
const header = { ProcTypeSeq: 0, PoPProcSerl: 0, ProcName: '  용접그룹' };
const proc = { ProcTypeSeq: 7, PoPProcSeq: 900, PoPProcSerl: 1, ProdPlanSeq: 100, TemplatProcNo: '1', ProcTypeProcNo: '2', SrtDate: '20260803', EndDate: '20260803' };

describe('화면9 behaviors', () => {
  it('isExistingPlan / isGroupHeader', () => {
    expect(isExistingPlan(masterOld)).toBe(true);
    expect(isExistingPlan(master)).toBe(false);
    expect(isGroupHeader(header)).toBe(true);
    expect(isGroupHeader(proc)).toBe(false);
  });
  it('withDetailRowKey: 저장행=PK3키, 미리보기행=P_구성(충돌 없음)', () => {
    const [saved] = withDetailRowKey([proc]);
    expect(saved._rowKey).toBe('900_1_100');
    const [prev] = withDetailRowKey([{ ...proc, PoPProcSeq: 0, PoPProcSerl: 0 }]);
    expect(prev._rowKey).toBe('P_1_2_0');
  });
  it('buildSavePlanPayload: 신규=전행 A + 마스터 colfill(mtd5_exec2), 헤더 제외', () => {
    const rows = buildSavePlanPayload([header, proc], master);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      WorkingTag: 'A', PoPProcSeq: 0,
      ProdPlanSeq: 100, ItemClassSeq: 9, ModelSeq: 3, SerialNo: 'SN', TemplateSeq: 5,
    });
  });
  it('buildSavePlanPayload: 기존=전행 U(원행 PoPProcSeq 유지)', () => {
    const rows = buildSavePlanPayload([proc], masterOld);
    expect(rows[0]).toMatchObject({ WorkingTag: 'U', PoPProcSeq: 900 });
  });
  it('buildBatchPayload: 기존계획 행 분리 보고(skippedExisting)', () => {
    const { rows, skippedExisting } = buildBatchPayload([master, masterOld]);
    expect(rows).toHaveLength(1);
    expect(skippedExisting).toBe(1);
  });
  it('cascadeCheckKeys: 체크 지점 이후 공정행 전부(헤더 제외) — mtd17', () => {
    const list = [
      { key: 'h1', data: header }, { key: 'a', data: proc },
      { key: 'h2', data: header }, { key: 'b', data: { ...proc, PoPProcSerl: 2 } },
    ];
    expect(cascadeCheckKeys(list, 'a')).toEqual(['a', 'b']);
  });
  it('validateAddDateInput: 0/-61 거부 메시지, -60·3 통과', () => {
    expect(validateAddDateInput(0)).not.toBeNull();
    expect(validateAddDateInput(-61)).not.toBeNull();
    expect(validateAddDateInput(-60)).toBeNull();
    expect(validateAddDateInput(3)).toBeNull();
  });
  it('previewReady: 템플릿+시작일 둘 다 충족 시에만 true(자동 미리보기 게이트)', () => {
    expect(previewReady({ TemplateSeq: 5, ProcSrtDate: '20260803' })).toBe(true);
    expect(previewReady({ TemplateSeq: 0, ProcSrtDate: '20260803' })).toBe(false);
    expect(previewReady({ TemplateSeq: 5, ProcSrtDate: '2026' })).toBe(false);
  });
  describe('buildShiftAllPayload (T6 리뷰 픽스: 행별 AddDate 우선, 전역값 선검증 봉쇄 해소)', () => {
    it('행별 AddDate(5)만 있고 전역=0 → rows[0].AddDate=5, error null(리뷰 재현 시나리오)', () => {
      const { rows, error } = buildShiftAllPayload([{ ...masterOld, AddDate: 5 }], 0);
      expect(error).toBeNull();
      expect(rows[0].AddDate).toBe(5);
    });
    it('전역=3, 행별 없음(0) → AddDate=3', () => {
      const { rows, error } = buildShiftAllPayload([masterOld], 3);
      expect(error).toBeNull();
      expect(rows[0].AddDate).toBe(3);
    });
    it('행별 -61 → error 문자열(rows [])', () => {
      const { rows, error } = buildShiftAllPayload([{ ...masterOld, AddDate: -61 }], 0);
      expect(error).not.toBeNull();
      expect(rows).toEqual([]);
    });
    it('전역=0·행별 없음 → error 문자열', () => {
      const { rows, error } = buildShiftAllPayload([masterOld], 0);
      expect(error).not.toBeNull();
      expect(rows).toEqual([]);
    });
    it('빈 배열 → {rows:[], error:null}', () => {
      expect(buildShiftAllPayload([], 5)).toEqual({ rows: [], error: null });
    });
  });
});
