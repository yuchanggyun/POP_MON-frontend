import {
  parseHhmmToMin,
  procStatus,
  achievementPct,
  progressPct,
  shipRisk,
  assembleUnits,
  assembleDetail,
  buildEnvelope,
  monthRange,
  dedupeAndRenumber,
  type RawUnitRow,
  type RawWorkRow,
  type DetailInput,
} from './unit-progress.util';

const unit = (o: Partial<RawUnitRow>): RawUnitRow => ({
  QNo: 1,
  ModelSeq: 55,
  ModelName: 'CP38RZ',
  SerialNo: '1038',
  ProdPlanNo: 'CP001',
  ProdPlanSeq: 900,
  ProdPlanSrtDate: '20260101',
  ProdPlanEndDate: '20260301',
  RecentWorkingDate: '20260701',
  ...o,
});

describe('monthRange', () => {
  it('포함 범위 전개 (연도 넘김)', () => {
    expect(monthRange('202605', '202608')).toEqual(['202605', '202606', '202607', '202608']);
    expect(monthRange('202511', '202602')).toEqual(['202511', '202512', '202601', '202602']);
    expect(monthRange('202607', '202607')).toEqual(['202607']);
  });
  it('역순이면 스왑, 최대 12개월 캡, 비정형은 빈 배열', () => {
    expect(monthRange('202608', '202605')).toEqual(['202605', '202606', '202607', '202608']);
    expect(monthRange('202501', '202612')).toHaveLength(12); // 24개월 요청 → 12 캡
    expect(monthRange('', '202607')).toEqual([]);
    expect(monthRange('2026', '202607')).toEqual([]);
  });
});

describe('dedupeAndRenumber', () => {
  it('ProdPlanSeq 중복 제거(최근작업일 최대 유지) + SP 정렬로 QNo 재부여', () => {
    const rows = [
      unit({ ProdPlanSeq: 2, ProdPlanNo: 'CP002', SerialNo: '10', RecentWorkingDate: '20260605' }),
      unit({ ProdPlanSeq: 1, ProdPlanNo: 'CP001', SerialNo: '2', RecentWorkingDate: '20260610' }),
      unit({ ProdPlanSeq: 1, ProdPlanNo: 'CP001', SerialNo: '2', RecentWorkingDate: '20260702' }), // 중복(더 최근)
      unit({ ProdPlanSeq: 3, ProdPlanNo: 'CP001', SerialNo: '9', RecentWorkingDate: '20260601' }),
    ];
    const out = dedupeAndRenumber(rows);
    expect(out).toHaveLength(3); // ProdPlanSeq 1 중복 제거
    // 정렬: ProdPlanNo(CP001<CP002), 같은 CP001 내 숫자시리얼 2<9
    expect(out.map((r) => r.ProdPlanSeq)).toEqual([1, 3, 2]);
    expect(out.map((r) => r.QNo)).toEqual([1, 2, 3]);
    // 중복은 최근작업일 큰 행 유지
    expect(out[0].RecentWorkingDate).toBe('20260702');
  });
});

const work = (o: Partial<RawWorkRow>): RawWorkRow => ({
  WorkSeq: 1,
  PoPProcSeq: 10,
  ProcTypeSeq: 100,
  ProcSeq: 5,
  WorkingSTDate: '20260701',
  WorkingSTTime: '08:00',
  WorkingENDDate: '',
  WorkingENDTime: '',
  ToTWorkerCNT: 2,
  WorkStatus: 0,
  EndYN: '0',
  StopType: 0,
  ...o,
});

describe('parseHhmmToMin', () => {
  it("'12:30' → 750, 트림 허용", () => {
    expect(parseHhmmToMin('12:30')).toBe(750);
    expect(parseHhmmToMin(' 08:05 ')).toBe(485);
  });
  it('비정형(빈값/한자리/문자) → null', () => {
    expect(parseHhmmToMin('')).toBeNull();
    expect(parseHhmmToMin('8:5')).toBeNull();
    expect(parseHhmmToMin('abc')).toBeNull();
    expect(parseHhmmToMin(null)).toBeNull();
  });
});

describe('procStatus (스펙 §3.1 우선순위)', () => {
  it('미종결 이상 → error (완료여도 이상 우선)', () => {
    const rows = [work({ WorkSeq: 7, EndYN: '1' })];
    expect(procStatus(rows, new Set([7]))).toBe('error');
  });
  it("EndYN='1' 또는 WorkStatus=2000278004 → done", () => {
    expect(procStatus([work({ EndYN: '1' })], new Set())).toBe('done');
    expect(procStatus([work({ WorkStatus: 2000278004 })], new Set())).toBe('done');
  });
  it('투입시각 있고 미완료 → working, 실적행 없음 → idle', () => {
    expect(procStatus([work({})], new Set())).toBe('working');
    expect(procStatus([], new Set())).toBe('idle');
  });
  it('다중 행 대표: 이상>작업중>완료 (스펙 §3.1 말미)', () => {
    expect(
      procStatus([work({ EndYN: '1' }), work({ WorkSeq: 2 })], new Set()),
    ).toBe('working');
  });
});

describe('지표', () => {
  it('achievementPct = 표준÷작업×100 반올림, 결측 → null', () => {
    expect(achievementPct(540, 600)).toBe(90);
    expect(achievementPct(600, 540)).toBe(111);
    expect(achievementPct(null, 600)).toBeNull();
    expect(achievementPct(540, 0)).toBeNull();
  });
  it('progressPct: 전체 0이면 0', () => {
    expect(progressPct(3, 12)).toBe(25);
    expect(progressPct(0, 0)).toBe(0);
  });
  it('shipRisk 경계: 여유 ≥3 높음 / ≥0 보통 / <0 위험 / null 판정불가', () => {
    expect(shipRisk(10, 7)).toBe('높음'); // 여유 3
    expect(shipRisk(5, 3)).toBe('보통'); // 여유 2
    expect(shipRisk(5, 5)).toBe('보통'); // 여유 0
    expect(shipRisk(2, 3)).toBe('위험'); // 여유 -1
    expect(shipRisk(null, 3)).toBe('판정불가');
  });
});

describe('buildEnvelope', () => {
  it('DataBlock1 봉투 + XML 이스케이프', () => {
    expect(buildEnvelope({ FactUnit: 3, SerialNo: 'A&B' })).toBe(
      '<ROOT><DataBlock1><FactUnit>3</FactUnit><SerialNo>A&amp;B</SerialNo></DataBlock1></ROOT>',
    );
  });
});

describe('assembleUnits', () => {
  it('SP1 행 + 진행률 병합 (누락 ProdPlanSeq → 0/0)', () => {
    const units = assembleUnits(
      [
        {
          QNo: 1, ModelSeq: 55, ModelName: 'EAP2000', SerialNo: '003',
          ProdPlanNo: 'PP-1', ProdPlanSeq: 900,
          ProdPlanSrtDate: '20260601', ProdPlanEndDate: '20260830',
          RecentWorkingDate: '20260710',
        },
      ],
      [{ ProdPlanSeq: 900, total: 15, done: 12 }],
    );
    expect(units[0]).toMatchObject({
      prodPlanSeq: 900, modelName: 'EAP2000', serialNo: '003',
      doneProcs: 12, totalProcs: 15, progressPct: 80,
    });
    expect(
      assembleUnits(
        [{ QNo: 1, ModelSeq: 0, ModelName: null, SerialNo: 'X',
           ProdPlanNo: 'P', ProdPlanSeq: 1, ProdPlanSrtDate: '',
           ProdPlanEndDate: '', RecentWorkingDate: null }],
        [],
      )[0],
    ).toMatchObject({ doneProcs: 0, totalProcs: 0, progressPct: 0 });
  });

  it('SP recordset의 QNo 비정렬 입력(3,1,2) → 반환은 QNo 오름차순(1,2,3) (실DB 게이트 실측)', () => {
    const row = (qno: number, prodPlanSeq: number) => ({
      QNo: qno, ModelSeq: 1, ModelName: 'M', SerialNo: `S${qno}`,
      ProdPlanNo: `PP-${qno}`, ProdPlanSeq: prodPlanSeq,
      ProdPlanSrtDate: '20260601', ProdPlanEndDate: '20260830',
      RecentWorkingDate: null,
    });
    const units = assembleUnits(
      [row(3, 903), row(1, 901), row(2, 902)],
      [],
    );
    expect(units.map((u) => u.qno)).toEqual([1, 2, 3]);
  });

  it('QNo 문자열 입력(드라이버 반환) → Number 강제 변환 + 정렬 정상 (2026-07-14)', () => {
    const units = assembleUnits(
      [
        {
          QNo: '7' as unknown as number, ModelSeq: 1, ModelName: 'M1', SerialNo: 'S7',
          ProdPlanNo: 'PP-7', ProdPlanSeq: 907,
          ProdPlanSrtDate: '20260601', ProdPlanEndDate: '20260830',
          RecentWorkingDate: null,
        },
        {
          QNo: '3' as unknown as number, ModelSeq: 1, ModelName: 'M3', SerialNo: 'S3',
          ProdPlanNo: 'PP-3', ProdPlanSeq: 903,
          ProdPlanSrtDate: '20260601', ProdPlanEndDate: '20260830',
          RecentWorkingDate: null,
        },
      ],
      [],
    );
    expect(units[0].qno).toBe(3);
    expect(units[1].qno).toBe(7);
    expect(typeof units[0].qno).toBe('number');
  });
});

describe('assembleDetail', () => {
  const base: DetailInput = {
    planRows: [
      { PoPProcSeq: 10, ProcTypeSeq: 100, ProcSeq: 5, ProcLocSeq: 1,
        ProcLocName: '제관', ProcTypeName: '밸브제관', ProcName: '1단 제관',
        ProcNo: '1', ToProcNo: '1', SrtDate: '20260701', SrtTime: '08:00',
        EndDate: '20260701', EndTime: '17:00', ModelSeq: 55,
        ModelName: 'EAP2000', SerialNo: '003', StdWorkMin: 540 },
      { PoPProcSeq: 11, ProcTypeSeq: 101, ProcSeq: 6, ProcLocSeq: 1,
        ProcLocName: '제관', ProcTypeName: '실린더제관', ProcName: '2단 제관',
        ProcNo: '2', ToProcNo: '2', SrtDate: '20260702', SrtTime: '08:00',
        EndDate: '20260702', EndTime: '17:00', ModelSeq: 55,
        ModelName: 'EAP2000', SerialNo: '003', StdWorkMin: 540 },
      { PoPProcSeq: 20, ProcTypeSeq: 200, ProcSeq: 9, ProcLocSeq: 2,
        ProcLocName: '메인 조립', ProcTypeName: '메인조립', ProcName: '조립',
        ProcNo: '3', ToProcNo: '3', SrtDate: '', SrtTime: '',
        EndDate: '', EndTime: '', ModelSeq: 55,
        ModelName: 'EAP2000', SerialNo: '003', StdWorkMin: null },
    ],
    workRows: [
      work({ WorkSeq: 1, PoPProcSeq: 10, ProcTypeSeq: 100, ProcSeq: 5,
        EndYN: '1', WorkingENDDate: '20260701', WorkingENDTime: '16:30' }),
      work({ WorkSeq: 2, PoPProcSeq: 11, ProcTypeSeq: 101, ProcSeq: 6 }),
    ],
    workerAggs: [
      { WorkSeq: 1, workMin: 480 },
      { WorkSeq: 2, workMin: 120 },
    ],
    openErrorWorkSeqs: [2],
    mps: { ProdPlanNo: 'PP-1', FactUnit: 3, SrtDate: '20260601', EndDate: '20260830' },
  };

  it('로케이션 그룹(수순 유지)·대표상태·요약 지표 일괄 검증', () => {
    // today=20260710 → 출하예정 20260702(계획 EndDate 최대) 기준 잔여 -8일
    const d = assembleDetail(base, new Date(2026, 6, 10));
    expect(d.locations.map((l) => l.procLocName)).toEqual(['제관', '메인 조립']);
    expect(d.locations[0].status).toBe('error'); // 공정11 미종결 이상
    expect(d.locations[0].procs[0]).toMatchObject({
      procTypeName: '밸브제관', status: 'done',
      inputAt: '20260701 08:00', outputAt: '20260701 16:30',
      stdMin: 540, workMin: 480, achievementPct: 113,
    });
    expect(d.locations[1].procs[0].status).toBe('idle');
    expect(d.locations[1].procs[0].stdMin).toBeNull();
    expect(d.summary).toMatchObject({
      modelName: 'EAP2000', serialNo: '003', prodPlanNo: 'PP-1',
      doneProcs: 1, totalProcs: 3, progressPct: 33,
      shipDate: '20260702', remainDays: -8, risk: '위험',
      stdTotalMin: 1080, workTotalMin: 600,
    });
    // 작업 상세: 실적행 2건, 수순공정=ProcTypeName·실적공정=ProcName
    expect(d.workDetails).toHaveLength(2);
    expect(d.workDetails[0]).toMatchObject({
      procTypeName: '밸브제관', procName: '1단 제관',
      inputAt: '20260701 08:00', outputAt: '20260701 16:30',
      workMin: 480, workerCnt: 2, status: 'done',
    });
  });

  it('계획 시각 전무 → 표준/달성률/출하일 null, risk 판정불가', () => {
    const d = assembleDetail(
      { ...base, planRows: [base.planRows[2]], workRows: [], workerAggs: [], openErrorWorkSeqs: [] },
      new Date(2026, 6, 10),
    );
    expect(d.summary.shipDate).toBeNull();
    expect(d.summary.remainDays).toBeNull();
    expect(d.summary.risk).toBe('판정불가');
    expect(d.summary.stdTotalMin).toBeNull();
  });

  it('동일 공정 다중 실적행: 투입=MIN, 산출=완료행 MAX, 작업시간=워커집계 합', () => {
    const planRows = [base.planRows[0]]; // PoPProcSeq=10, ProcTypeSeq=100, ProcSeq=5
    const workRows = [
      work({
        WorkSeq: 1, PoPProcSeq: 10, ProcTypeSeq: 100, ProcSeq: 5,
        WorkingSTDate: '20260702', WorkingSTTime: '09:00',
        EndYN: '1', WorkingENDDate: '20260702', WorkingENDTime: '15:00',
      }),
      work({
        WorkSeq: 2, PoPProcSeq: 10, ProcTypeSeq: 100, ProcSeq: 5,
        WorkingSTDate: '20260701', WorkingSTTime: '08:00',
        EndYN: '1', WorkingENDDate: '20260703', WorkingENDTime: '11:00',
      }),
    ];
    const d = assembleDetail(
      {
        ...base,
        planRows,
        workRows,
        workerAggs: [
          { WorkSeq: 1, workMin: 100 },
          { WorkSeq: 2, workMin: 50 },
        ],
        openErrorWorkSeqs: [],
      },
      new Date(2026, 6, 10),
    );
    expect(d.locations[0].procs[0]).toMatchObject({
      inputAt: '20260701 08:00', // MIN(행A 20260702 09:00, 행B 20260701 08:00)
      outputAt: '20260703 11:00', // 완료행 MAX(행A 20260702 15:00, 행B 20260703 11:00)
      status: 'done',
      workMin: 150, // 100 + 50
    });
  });
});
