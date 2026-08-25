import {
  assembleDailyWorkListPivot,
  assertDailyWorkListSpWhitelisted,
  buildEnvelope,
  DAILY_WORK_LIST_SP_WHITELIST,
  mergeProdPlanNo,
  PivotRow,
  RawCellRow,
  RawColumnRow,
  RawFixedRow,
} from './daily-work-list.util';
import {
  assertTab2FilterRequired,
  DailyWorkListTab2QueryDto,
} from './dto/request';

describe('daily-work-list.util', () => {
  it('whitelist에 저장/체크 SP가 없다 (GET 전용 계약)', () => {
    for (const sp of Object.keys(DAILY_WORK_LIST_SP_WHITELIST)) {
      expect(sp).not.toMatch(/Save|Update|Delete|Check|Create|Batch/i);
    }
  });

  it('미등재 SP는 assert에서 throw', () => {
    expect(() =>
      assertDailyWorkListSpWhitelisted('evdm_SPDPOPDailyWorkSave'),
    ).toThrow('SP not whitelisted');
  });

  it('buildEnvelope는 DataBlock1 봉투 + XML 이스케이프', () => {
    expect(buildEnvelope({ FactUnit: 4, Name: 'A&B<C>' })).toBe(
      '<ROOT><DataBlock1><FactUnit>4</FactUnit>' +
        '<Name>A&amp;B&lt;C&gt;</Name></DataBlock1></ROOT>',
    );
  });

  describe('assembleDailyWorkListPivot', () => {
    const columnRows: RawColumnRow[] = [
      // 의도적 역순 입력 — ColIDX 정렬 검증
      {
        ColIDX: 1,
        Title: '제1 공정흐름유형',
        TitleSeq: 1,
        Title2: '공정계획일자',
        TitleSeq2: '1',
      },
      {
        ColIDX: 0,
        Title: '제1 공정흐름유형',
        TitleSeq: 1,
        Title2: '공정흐름유형',
        TitleSeq2: '0',
      },
    ];
    const fixedRows: RawFixedRow[] = [
      {
        RowIDX: 0,
        ModelSeq: 20012215,
        ProdPlanSeq: 561237,
        ModelName: 'ERL18C',
        SerialNo: '0000',
      },
      {
        RowIDX: 1,
        ModelSeq: 20012260,
        ProdPlanSeq: 524513,
        ModelName: 'ERL33C',
        SerialNo: '2025006',
      },
    ];

    it('컬럼을 ColIDX 순으로 정렬하고 TitleSeq2(문자열)를 number로 파싱한다', () => {
      const cellRows: RawCellRow[] = [
        { RowIDX: 0, ColIDX: 0, StatusValue: 'A' },
        { RowIDX: 0, ColIDX: 1, StatusValue: '20260701' },
      ];
      const { columns } = assembleDailyWorkListPivot(
        columnRows,
        fixedRows,
        cellRows,
      );
      expect(columns.map((c) => c.colIdx)).toEqual([0, 1]);
      expect(columns.map((c) => c.subTitleSeq)).toEqual([0, 1]);
      expect(columns[0].groupTitle).toBe('제1 공정흐름유형');
      expect(columns[0].subTitle).toBe('공정흐름유형');
    });

    it('브리프 H: 셀이 하나도 매칭되지 않는 고정행(다른 FactUnit)은 결과에서 제외한다', () => {
      // RowIDX=0에만 셀이 존재 → resultset[1]엔 있어도(FactUnit 미필터) RowIDX=1은 제외되어야 함
      const cellRows: RawCellRow[] = [
        { RowIDX: 0, ColIDX: 0, StatusValue: 'FE_사다리 사다리제관' },
        { RowIDX: 0, ColIDX: 1, StatusValue: '20260701' },
      ];
      const { rows } = assembleDailyWorkListPivot(
        columnRows,
        fixedRows,
        cellRows,
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        rowIdx: 0,
        modelName: 'ERL18C',
        serialNo: '0000',
        cells: { '0': 'FE_사다리 사다리제관', '1': '20260701' },
      });
    });

    it('화면11 delta: ProdPlanSeq(#DynamicFixDataSet)를 prodPlanSeq로 통과시키고, prodPlanNo는 이 단계에선 빈 문자열이다 (보조조회 병합은 mergeProdPlanNo가 담당, 리뷰 픽스)', () => {
      const cellRows: RawCellRow[] = [
        { RowIDX: 0, ColIDX: 0, StatusValue: 'A' },
        { RowIDX: 1, ColIDX: 0, StatusValue: 'B' },
      ];
      const { rows } = assembleDailyWorkListPivot(
        columnRows,
        fixedRows,
        cellRows,
      );
      expect(rows.map((r) => r.prodPlanSeq)).toEqual([561237, 524513]);
      expect(rows.map((r) => r.prodPlanNo)).toEqual(['', '']);
    });

    it('RowIDX/ColIDX null 셀은 무시한다', () => {
      const cellRows: RawCellRow[] = [
        { RowIDX: null, ColIDX: 0, StatusValue: 'X' },
        { RowIDX: 0, ColIDX: null, StatusValue: 'Y' },
        { RowIDX: 0, ColIDX: 0, StatusValue: 'Z' },
      ];
      const { rows } = assembleDailyWorkListPivot(
        columnRows,
        fixedRows,
        cellRows,
      );
      expect(rows).toHaveLength(1);
      expect(rows[0].cells).toEqual({ '0': 'Z' });
    });

    it('(RowIDX,ColIDX) 중복 셀은 last-wins로 병합한다', () => {
      const cellRows: RawCellRow[] = [
        { RowIDX: 0, ColIDX: 0, StatusValue: '먼저' },
        { RowIDX: 0, ColIDX: 0, StatusValue: '나중' },
      ];
      const { rows } = assembleDailyWorkListPivot(
        columnRows,
        fixedRows,
        cellRows,
      );
      expect(rows[0].cells['0']).toBe('나중');
    });
  });

  describe('mergeProdPlanNo (리뷰 픽스 — _TPDMPSDailyProdPlan.ProdPlanNo 보조조회 병합)', () => {
    const baseRow = (over: Partial<PivotRow>): PivotRow => ({
      rowIdx: 0,
      modelSeq: 20012215,
      prodPlanSeq: 561237,
      prodPlanNo: '',
      modelName: 'ERL18C',
      serialNo: '0000',
      cells: {},
      ...over,
    });

    it('Map에 매칭되는 ProdPlanSeq는 ProdPlanNo로 채운다', () => {
      const rows = [baseRow({ prodPlanSeq: 561237 })];
      const map = new Map([[561237, 'PP-2026-0001']]);
      const merged = mergeProdPlanNo(rows, map);
      expect(merged[0].prodPlanNo).toBe('PP-2026-0001');
    });

    it('Map에 없는 ProdPlanSeq(보조조회 미매칭)는 빈 문자열을 유지한다 (PivotGrid가 prodPlanSeq로 폴백 표시)', () => {
      const rows = [baseRow({ prodPlanSeq: 999999 })];
      const merged = mergeProdPlanNo(rows, new Map());
      expect(merged[0].prodPlanNo).toBe('');
    });

    it('행마다 서로 다른 ProdPlanSeq를 각각 올바르게 매핑한다 (다건 병합)', () => {
      const rows = [
        baseRow({ rowIdx: 0, prodPlanSeq: 561237 }),
        baseRow({ rowIdx: 1, prodPlanSeq: 524513, modelName: 'ERL33C', serialNo: '2025006' }),
      ];
      const map = new Map([
        [561237, 'PP-2026-0001'],
        [524513, 'PP-2026-0002'],
      ]);
      const merged = mergeProdPlanNo(rows, map);
      expect(merged.map((r) => r.prodPlanNo)).toEqual(['PP-2026-0001', 'PP-2026-0002']);
    });

    it('원본 rows 배열/객체를 변경하지 않는다 (불변성)', () => {
      const rows = [baseRow({ prodPlanSeq: 561237 })];
      const map = new Map([[561237, 'PP-2026-0001']]);
      const merged = mergeProdPlanNo(rows, map);
      expect(rows[0].prodPlanNo).toBe('');
      expect(merged).not.toBe(rows);
      expect(merged[0]).not.toBe(rows[0]);
    });
  });

  describe('assertTab2FilterRequired (게이트 ②)', () => {
    const base = { factUnit: 4 } as DailyWorkListTab2QueryDto;

    it('modelSeq/serialNo 둘 다 부재 → 400 throw', () => {
      expect(() => assertTab2FilterRequired({ ...base })).toThrow(
        '기종 또는 호기를 지정하세요.',
      );
    });

    it('modelSeq=0, serialNo=undefined → 400 throw', () => {
      expect(() =>
        assertTab2FilterRequired({ ...base, modelSeq: 0 }),
      ).toThrow('기종 또는 호기를 지정하세요.');
    });

    it('modelSeq=undefined, serialNo=빈 문자열 → 400 throw', () => {
      expect(() =>
        assertTab2FilterRequired({ ...base, serialNo: '' }),
      ).toThrow('기종 또는 호기를 지정하세요.');
    });

    it('serialNo가 공백뿐 → 400 throw (trim 처리 확인)', () => {
      expect(() =>
        assertTab2FilterRequired({ ...base, serialNo: '   ' }),
      ).toThrow('기종 또는 호기를 지정하세요.');
    });

    it('modelSeq>0만 있으면 통과', () => {
      expect(() =>
        assertTab2FilterRequired({ ...base, modelSeq: 20012260 }),
      ).not.toThrow();
    });

    it('serialNo 비공백만 있으면 통과', () => {
      expect(() =>
        assertTab2FilterRequired({ ...base, serialNo: '0000' }),
      ).not.toThrow();
    });
  });
});
