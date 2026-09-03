import { describe, it, expect } from 'vitest';
import {
  isExistingPlan, isGroupHeader, withDetailRowKey, stampMasterContext, stripInternalFields,
  buildSavePlanPayload, buildBatchPayload, buildShiftProcPayload, cascadeCheckKeys,
  validateAddDateInput, previewReady, buildShiftAllPayload, withEditableDetailDates,
  masterRowClass, masterRowBadge, hasWorkStarted, detailRowClass, detailRowBadge,
} from './behaviors';

const master = { ProdPlanSeq: 100, PoPProcSeq: 0, TemplateSeq: 5, ItemClassSeq: 9, ModelSeq: 3, SerialNo: 'SN', ProcSrtDate: '20260803' };
const masterOld = { ...master, PoPProcSeq: 900 };
const masterB = { ProdPlanSeq: 200, PoPProcSeq: 0, TemplateSeq: 55, ItemClassSeq: 99, ModelSeq: 33, SerialNo: 'SN-B', ProcSrtDate: '20260810' };
const header = { ProcTypeSeq: 0, PoPProcSerl: 0, ProcName: '  용접그룹' };
const proc = { ProcTypeSeq: 7, PoPProcSeq: 900, PoPProcSerl: 1, ProdPlanSeq: 100, TemplatProcNo: '1', ProcTypeProcNo: '2', SrtDate: '20260803', EndDate: '20260803' };

describe('화면9 behaviors', () => {
  it('masterRowClass / masterRowBadge: 저장된 계획(PoPProcSeq>0)만 색·배지, 신규 초안은 무표시', () => {
    expect(masterRowClass(masterOld)).toBe('pmx-row-saved');
    expect(masterRowClass(master)).toBe('');
    expect(masterRowBadge(masterOld)).toEqual({ label: '저장됨', cls: 'pmx-chip pmx-chip-info' });
    expect(masterRowBadge(master)).toBeNull();
  });
  it('hasWorkStarted / detailRowClass / detailRowBadge: 최초작업일시(MinWT) 입력 행만 색·배지 — 공백·null·그룹헤더는 무표시', () => {
    const worked = { ...proc, MinWT: '2026-09-03 08:31' };
    expect(hasWorkStarted(worked)).toBe(true);
    expect(hasWorkStarted(proc)).toBe(false);
    expect(hasWorkStarted({ ...proc, MinWT: '   ' })).toBe(false);
    expect(hasWorkStarted({ ...proc, MinWT: null })).toBe(false);
    expect(detailRowClass(worked)).toBe('pmx-row-worked');
    expect(detailRowClass(proc)).toBe('');
    expect(detailRowClass({ ...header, MinWT: '2026-09-03 08:31' })).toBe('');
    expect(detailRowBadge(worked)).toEqual({ label: '작업시작', cls: 'pmx-chip pmx-chip-mod' });
    expect(detailRowBadge(proc)).toBeNull();
  });
  it('isExistingPlan / isGroupHeader', () => {
    expect(isExistingPlan(masterOld)).toBe(true);
    expect(isExistingPlan(master)).toBe(false);
    expect(isGroupHeader(header)).toBe(true);
    expect(isGroupHeader(proc)).toBe(false);
  });
  it('withDetailRowKey: 저장행=PK3키+idx(M-신규1: 그룹헤더 등과 키 충돌 원천 차단), 미리보기행=P_구성(충돌 없음)', () => {
    const [saved] = withDetailRowKey([proc]);
    expect(saved._rowKey).toBe('900_1_100_0');
    const [prev] = withDetailRowKey([{ ...proc, PoPProcSeq: 0, PoPProcSerl: 0 }]);
    expect(prev._rowKey).toBe('P_1_2_0');
  });
  describe('stampMasterContext (Critical-1: 드릴 시점 마스터 컨텍스트 스탬프)', () => {
    it('행에 값이 없는 경우(원본 proc 픽스처엔 4필드가 없음) 마스터 값으로 채우고, ProdPlanSeq는 항상 강제 + _drillMasterKey/_drillIsExisting 스탬프', () => {
      const [stamped] = stampMasterContext([proc], master);
      expect(stamped).toMatchObject({
        ProdPlanSeq: 100, ItemClassSeq: 9, ModelSeq: 3, SerialNo: 'SN', TemplateSeq: 5,
        _drillMasterKey: '100', _drillIsExisting: false,
      });
    });
    it('기존계획 마스터로 드릴하면 _drillIsExisting=true', () => {
      const [stamped] = stampMasterContext([proc], masterOld);
      expect(stamped._drillIsExisting).toBe(true);
      expect(stamped._drillMasterKey).toBe('100'); // masterOld도 ProdPlanSeq=100(같은 계획의 기존/신규 변형)
    });
    it('N2 리뷰 정정: 행 자신에 값이 있으면 마스터로 덮어쓰지 않는다(colfill 범위 축소, ProdPlanSeq만 항상 강제)', () => {
      const rowWithOwnValues = { ...proc, TemplateSeq: 77, ItemClassSeq: 88, ModelSeq: 66, SerialNo: 'ROW-SN' };
      const [stamped] = stampMasterContext([rowWithOwnValues], master);
      expect(stamped).toMatchObject({
        ProdPlanSeq: 100, // 항상 마스터 강제(계획 소속 고정)
        TemplateSeq: 77, ItemClassSeq: 88, ModelSeq: 66, SerialNo: 'ROW-SN', // 행 자신의 값 우선
      });
    });
  });
  it('buildSavePlanPayload: 신규=전행 A + 스탬프된 5필드 colfill(mtd5_exec2), 헤더 제외', () => {
    const stamped = stampMasterContext([header, proc], master);
    const rows = buildSavePlanPayload(stamped);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      WorkingTag: 'A', PoPProcSeq: 0,
      ProdPlanSeq: 100, ItemClassSeq: 9, ModelSeq: 3, SerialNo: 'SN', TemplateSeq: 5,
    });
  });
  it('buildSavePlanPayload: 기존=전행 U(원행 PoPProcSeq 유지)', () => {
    const stamped = stampMasterContext([proc], masterOld);
    const rows = buildSavePlanPayload(stamped);
    expect(rows[0]).toMatchObject({ WorkingTag: 'U', PoPProcSeq: 900 });
  });
  it('buildSavePlanPayload: 빈 배열(헤더만) → []', () => {
    const stamped = stampMasterContext([header], master);
    expect(buildSavePlanPayload(stamped)).toEqual([]);
  });
  it('★재발방지(Critical-1 핵심): 마스터A로 드릴한 뒤 마스터B를 선택해도 저장 페이로드는 드릴 시점(A) 값 유지 — ' +
     'buildSavePlanPayload는 masterRow를 인자로 받지 않고 스탬프만 참조하므로 B가 끼어들 경로가 없다', () => {
    const drilledUnderA = stampMasterContext([proc], master); // 더블클릭 드릴 시점 = master(ProdPlanSeq=100)
    // 이 시점 이후 사용자가 masterB(ProdPlanSeq=200)를 단일클릭 선택했다고 가정해도, buildSavePlanPayload는
    // masterRow 인자를 받지 않으므로(시그니처 자체가 차단) masterB를 참조할 수 없다.
    const rows = buildSavePlanPayload(drilledUnderA);
    expect(rows[0].ProdPlanSeq).toBe(master.ProdPlanSeq);
    expect(rows[0].ProdPlanSeq).not.toBe(masterB.ProdPlanSeq);
    expect(rows[0]).toMatchObject({ TemplateSeq: master.TemplateSeq, ItemClassSeq: master.ItemClassSeq });
  });
  it('buildShiftProcPayload: 스탬프된 ProdPlanSeq 유지 + AddDate 주입, 헤더 제외', () => {
    const stamped = stampMasterContext([header, proc], master);
    const rows = buildShiftProcPayload(stamped, 5);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ ProdPlanSeq: 100, AddDate: 5 });
  });
  describe('stripInternalFields (N1: 쓰기 POST 직전 `_`접두 내부 필드 제거)', () => {
    it('_rowKey/_drillMasterKey/_drillIsExisting 등 `_`로 시작하는 필드를 전부 제거', () => {
      const stamped = stampMasterContext(withDetailRowKey([proc]), master);
      const [stripped] = stripInternalFields(stamped);
      expect(stripped._rowKey).toBeUndefined();
      expect(stripped._drillMasterKey).toBeUndefined();
      expect(stripped._drillIsExisting).toBeUndefined();
      expect(stripped).toMatchObject({ ProdPlanSeq: 100, PoPProcSeq: 900 }); // 일반 필드는 그대로 유지
    });
    it('`_`로 시작하는 필드가 없으면 원본과 동등(idempotent)', () => {
      expect(stripInternalFields([proc])).toEqual([proc]);
    });
  });
  describe('withEditableDetailDates (Critical-2: SSNew2 SrtDate/EndDate 편집 가능화)', () => {
    it('SrtDate/EndDate cellType을 6→0으로 오버라이드, 그 외 컬럼은 무변경', () => {
      const cols = [
        { col: 1, title: '시작일', dataField: 'SrtDate', cellType: 6, hidden: false, readOnly: false, codeHelpConst: 0, maxLength: 8, decLength: 0 },
        { col: 2, title: '종료일', dataField: 'EndDate', cellType: 6, hidden: false, readOnly: false, codeHelpConst: 0, maxLength: 8, decLength: 0 },
        { col: 3, title: '공정명', dataField: 'ProcName', cellType: 0, hidden: false, readOnly: false, codeHelpConst: 0, maxLength: 50, decLength: 0 },
      ];
      const out = withEditableDetailDates(cols);
      expect(out.find((c) => c.dataField === 'SrtDate')?.cellType).toBe(0);
      expect(out.find((c) => c.dataField === 'EndDate')?.cellType).toBe(0);
      expect(out.find((c) => c.dataField === 'ProcName')?.cellType).toBe(0); // 원래도 0(변경 아님, 그대로 유지 확인)
    });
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
