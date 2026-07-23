import {
  assertWorkOkqtySpWhitelisted,
  buildEnvelope,
  mapWorkOkqtyRow,
  RawWorkOkqtyRow,
  WORK_OKQTY_SP_WHITELIST,
} from './work-okqty.util';

describe('work-okqty.util', () => {
  it('whitelist에 저장/체크 SP가 없다 (GET 전용 계약)', () => {
    for (const sp of Object.keys(WORK_OKQTY_SP_WHITELIST)) {
      expect(sp).not.toMatch(/Save|Update|Delete|Check|Create|Batch/i);
    }
  });

  it('미등재 SP는 assert에서 throw', () => {
    expect(() => assertWorkOkqtySpWhitelisted('_SPDSFCWorkReportSave')).toThrow(
      'SP not whitelisted',
    );
  });

  it('buildEnvelope는 DataBlock1 봉투 + XML 이스케이프', () => {
    expect(buildEnvelope({ StdDate: '20260701', Name: 'A&B<C>' })).toBe(
      '<ROOT><DataBlock1><StdDate>20260701</StdDate><Name>A&amp;B&lt;C&gt;</Name></DataBlock1></ROOT>',
    );
  });

  describe('mapWorkOkqtyRow (브리프 C표 매핑 순수함수)', () => {
    it('일반 행 — PascalCase 원본을 camelCase로, 날짜류는 문자열 유지', () => {
      const raw: RawWorkOkqtyRow = {
        ProdPlanNo: 'FE202601010009',
        WorkOrderNo: 'WO0001',
        WorkOrderSeq: 111,
        WorkOrderSerl: 1,
        WorkingDate: '202607',
        ModelName: 'EAP28',
        SerialNo: '1',
        ProcTypeName: '조립',
        ToTalWorkTime: '01:30',
        AllToTalWorkTime: '31:30',
        MonthlyOKQty: 0.4,
        AllOKQty: 1,
        ProcHour: null,
        WorkStartTime: '0900',
        WorkEndTime: '1800',
        WorkHour: 8,
        WorkDate: '20260723',
        Flag: 'A',
        FromPgmSeq: 2003743,
        ToPgmSeq: 1015,
      };
      const row = mapWorkOkqtyRow(raw);
      expect(row.prodPlanNo).toBe('FE202601010009');
      expect(row.workingDate).toBe('202607');
      expect(row.workDate).toBe('20260723');
      expect(row.workStartTime).toBe('0900');
      expect(row.monthlyOKQty).toBe(0.4);
      expect(row.procHour).toBeNull();
      expect(row.flag).toBe('A');
      expect(row.workOrderSeq).toBe(111);
      expect(row.fromPgmSeq).toBe(2003743);
      expect(row.toPgmSeq).toBe(1015);
    });

    it('NULL 원천값은 문자열은 빈값, 정수는 0으로 안전 변환', () => {
      const row = mapWorkOkqtyRow({});
      expect(row.prodPlanNo).toBe('');
      expect(row.workOrderSeq).toBe(0);
      expect(row.monthlyOKQty).toBeNull();
      expect(row.flag).toBe('');
    });

    it('§6b 없음(내부) 컬럼(TemplatProcNo 등)은 원본에 있어도 Row에 나타나지 않는다', () => {
      const row = mapWorkOkqtyRow({
        ProdPlanNo: 'X',
        TemplatProcNo: '7',
        WorkTimeGroup: 0,
        FactUnitOld: 3,
        DeptSeqOld: 0,
        WorkDateOld: '20260723',
        IDX_NO: 1,
      } as RawWorkOkqtyRow);
      expect(row).not.toHaveProperty('templatProcNo');
      expect(row).not.toHaveProperty('workTimeGroup');
      expect(row).not.toHaveProperty('factUnitOld');
      expect(row).not.toHaveProperty('deptSeqOld');
      expect(row).not.toHaveProperty('workDateOld');
      expect(row).not.toHaveProperty('idxNo');
    });
  });
});
