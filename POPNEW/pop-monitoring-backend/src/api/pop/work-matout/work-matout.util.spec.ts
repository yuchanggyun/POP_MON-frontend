import {
  assertWorkMatoutSpWhitelisted,
  buildEnvelope,
  currentYearMonth,
  mapWorkMatoutRow,
  RawWorkMatoutRow,
  WORK_MATOUT_SP_WHITELIST,
} from './work-matout.util';

describe('work-matout.util', () => {
  it('whitelist에 저장/체크 SP가 없다 (GET 전용 계약)', () => {
    for (const sp of Object.keys(WORK_MATOUT_SP_WHITELIST)) {
      expect(sp).not.toMatch(/Save|Update|Delete|Check|Create|Batch/i);
    }
  });

  it('미등재 SP는 assert에서 throw', () => {
    expect(() =>
      assertWorkMatoutSpWhitelisted('_SPDSFCWorkReportSave'),
    ).toThrow('SP not whitelisted');
  });

  it('buildEnvelope는 DataBlock1 봉투 + XML 이스케이프', () => {
    expect(buildEnvelope({ WorkOrderNo: 'A&B<C>' })).toBe(
      '<ROOT><DataBlock1><WorkOrderNo>A&amp;B&lt;C&gt;</WorkOrderNo></DataBlock1></ROOT>',
    );
  });

  it('currentYearMonth는 YYYYMM 6자를 반환한다', () => {
    expect(currentYearMonth(new Date(2026, 6, 21))).toBe('202607');
    expect(currentYearMonth(new Date(2026, 0, 5))).toBe('202601');
  });

  it('mapWorkMatoutRow는 원본 컬럼을 camelCase로 매핑한다 (Flag=A 경로)', () => {
    const raw: RawWorkMatoutRow = {
      WorkOrderSeq: 12345,
      WorkOrderSerl: 1,
      WorkOrderNoMat: null,
      WorkOrderNo: 'FE202512310267',
      ProdPlanNo: 'AT202607130015',
      WorkingDate: '202607',
      ModelName: 'EAP28',
      SerialNo: '2026001',
      ProcTypeName: 'FE_아웃트리거 조립 및 탑재',
      TemplatProcNo: '7',
      ToTalWorkTime: '01:30',
      AllToTalWorkTime: '31:30',
      Flag: 'A',
      OKQty: 0.4,
      AllOKQty: 0.4,
    };
    expect(mapWorkMatoutRow(raw)).toEqual({
      workOrderSeq: 12345,
      workOrderSerl: 1,
      workOrderNoMat: null,
      workOrderNo: 'FE202512310267',
      prodPlanNo: 'AT202607130015',
      workingDate: '202607',
      modelName: 'EAP28',
      serialNo: '2026001',
      procTypeName: 'FE_아웃트리거 조립 및 탑재',
      templatProcNo: '7',
      toTalWorkTime: '01:30',
      allToTalWorkTime: '31:30',
      flag: 'A',
      okQty: 0.4,
      allOKQty: 0.4,
    });
  });

  it('mapWorkMatoutRow는 null 컬럼을 그대로 보존한다 (Flag=E 경로 — 자재출고 无)', () => {
    const raw: RawWorkMatoutRow = {
      WorkOrderSeq: 999,
      WorkOrderSerl: 2,
      WorkOrderNoMat: null,
      WorkOrderNo: null,
      ProdPlanNo: null,
      WorkingDate: null,
      ModelName: null,
      SerialNo: null,
      ProcTypeName: null,
      TemplatProcNo: null,
      ToTalWorkTime: null,
      AllToTalWorkTime: null,
      Flag: 'E',
      OKQty: null,
      AllOKQty: null,
    };
    const mapped = mapWorkMatoutRow(raw);
    expect(mapped.flag).toBe('E');
    expect(mapped.workOrderNo).toBeNull();
    expect(mapped.okQty).toBeNull();
  });
});
