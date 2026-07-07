import {
  assembleSummary,
  assertProcTypeWorkSpWhitelisted,
  buildEnvelope,
  RawCellRow,
  RawColumnRow,
  RawFixedRow,
} from './proc-type-work.util';

describe('proc-type-work.util', () => {
  describe('assertProcTypeWorkSpWhitelisted', () => {
    it('화이트리스트 SP는 통과한다', () => {
      expect(() =>
        assertProcTypeWorkSpWhitelisted(
          'evdm_TPDPOPDailyWorkMonthlyProcTypeQuery',
        ),
      ).not.toThrow();
      expect(() =>
        assertProcTypeWorkSpWhitelisted('_SCACodeHelpFactUnit'),
      ).not.toThrow();
    });

    it('미등록 SP(쓰기 SP 포함)는 차단한다', () => {
      expect(() =>
        assertProcTypeWorkSpWhitelisted('evdm_SPDNewPOPDailyWorkATSave'),
      ).toThrow(/not whitelisted/);
      expect(() => assertProcTypeWorkSpWhitelisted('')).toThrow();
    });
  });

  describe('buildEnvelope', () => {
    it('DataBlock1 봉투를 만들고 XML 특수문자를 이스케이프한다', () => {
      const xml = buildEnvelope({ FactUnit: 3, SerialNo: 'A&B<C>' });
      expect(xml).toBe(
        '<ROOT><DataBlock1><FactUnit>3</FactUnit>' +
          '<SerialNo>A&amp;B&lt;C&gt;</SerialNo></DataBlock1></ROOT>',
      );
    });
  });

  describe('assembleSummary', () => {
    const columnRows: RawColumnRow[] = [
      // 의도적 역순 입력 — ColIDX 정렬 검증
      {
        ColIDX: 1,
        Title: '제1 공정흐름유형',
        TitleSeq: 1,
        Title2: '작업공수',
        TitleSeq2: '1',
      },
      {
        ColIDX: 0,
        Title: '제1 공정흐름유형',
        TitleSeq: 1,
        Title2: '공정흐름유형/표준공수',
        TitleSeq2: '0',
      },
      {
        ColIDX: 2,
        Title: '제2 공정흐름유형',
        TitleSeq: 2,
        Title2: '공정흐름유형/표준공수',
        TitleSeq2: 0,
      },
      {
        ColIDX: 3,
        Title: '제2 공정흐름유형',
        TitleSeq: 2,
        Title2: '작업공수',
        TitleSeq2: 1,
      },
    ];
    const fixedRows: RawFixedRow[] = [
      {
        RowIDX: 0,
        ProdPlanSeq: 557440,
        ModelSeq: 20014121,
        SerialNo: '2026001',
        ModelName: 'ERL18C',
        ProdPlanNo: 'FE202601010021',
        TotWorkTime: '15시간 30분',
      },
      {
        RowIDX: 1,
        ProdPlanSeq: 524513,
        ModelSeq: 20013907,
        SerialNo: '2025006',
        ModelName: 'ERL33C',
        ProdPlanNo: 'FE202501010041',
        TotWorkTime: '2시간 0분',
      },
    ];

    it('컬럼을 ColIDX 순으로 정렬하고 kind를 TitleSeq2(문자/숫자)로 판별한다', () => {
      const { columns } = assembleSummary(columnRows, fixedRows, []);
      expect(columns.map((c) => c.colIdx)).toEqual([0, 1, 2, 3]);
      expect(columns.map((c) => c.kind)).toEqual([
        'type',
        'hours',
        'type',
        'hours',
      ]);
      expect(columns[0].groupTitle).toBe('제1 공정흐름유형');
      expect(columns[0].subTitle).toBe('공정흐름유형/표준공수');
    });

    it('(RowIDX,ColIDX) 중복 셀은 last-wins로 병합한다 (SP set#2 실측 중복)', () => {
      const cellRows: RawCellRow[] = [
        { RowIDX: 0, ColIDX: 0, StatusValue: 'FE_사다리 사다리제관' },
        { RowIDX: 0, ColIDX: 0, StatusValue: 'FE_사다리 사다리제관_18' },
        { RowIDX: 0, ColIDX: 1, StatusValue: '42:30' },
        { RowIDX: 1, ColIDX: 0, StatusValue: 'FE_사다리 사다리제관' },
      ];
      const { rows } = assembleSummary(columnRows, fixedRows, cellRows);
      expect(rows[0].cells['0']).toBe('FE_사다리 사다리제관_18');
      expect(rows[0].cells['1']).toBe('42:30');
      expect(rows[1].cells['0']).toBe('FE_사다리 사다리제관');
      expect(rows[1].cells['1']).toBeUndefined();
    });

    it('RowIDX/ColIDX null 셀은 무시하고, 고정행 필드를 매핑한다', () => {
      const cellRows: RawCellRow[] = [
        { RowIDX: null, ColIDX: 0, StatusValue: 'X' },
        { RowIDX: 0, ColIDX: null, StatusValue: 'Y' },
      ];
      const { rows } = assembleSummary(columnRows, fixedRows, cellRows);
      expect(rows).toHaveLength(2);
      expect(rows[0]).toMatchObject({
        rowIdx: 0,
        modelName: 'ERL18C',
        serialNo: '2026001',
        prodPlanNo: 'FE202601010021',
        totWorkTime: '15시간 30분',
        cells: {},
      });
    });
  });
});
