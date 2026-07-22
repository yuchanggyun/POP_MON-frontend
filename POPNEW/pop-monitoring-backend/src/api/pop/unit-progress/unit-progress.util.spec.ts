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
  isExcludedProc,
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
  it('ProdPlanSeq 중복 제거(최근작업일 최대 유지) + 기종명→호기→계획번호 정렬로 QNo 재부여', () => {
    const rows = [
      unit({ ProdPlanSeq: 2, ModelName: 'CP61RZ1', SerialNo: '10', ProdPlanNo: 'CP002', RecentWorkingDate: '20260605' }),
      unit({ ProdPlanSeq: 1, ModelName: 'CP38RZ', SerialNo: '9', ProdPlanNo: 'CP001', RecentWorkingDate: '20260610' }),
      unit({ ProdPlanSeq: 1, ModelName: 'CP38RZ', SerialNo: '9', ProdPlanNo: 'CP001', RecentWorkingDate: '20260702' }), // 중복(더 최근)
      unit({ ProdPlanSeq: 3, ModelName: 'CP38RZ', SerialNo: '2', ProdPlanNo: 'CP009', RecentWorkingDate: '20260601' }),
    ];
    const out = dedupeAndRenumber(rows);
    expect(out).toHaveLength(3); // ProdPlanSeq 1 중복 제거
    // 정렬: 기종명 CP38RZ<CP61RZ1, CP38RZ 내 호기 숫자 2<9
    expect(out.map((r) => r.ProdPlanSeq)).toEqual([3, 1, 2]);
    expect(out.map((r) => r.QNo)).toEqual([1, 2, 3]);
    // 중복은 최근작업일 큰 행 유지 (seq1 = 정렬 후 index 1)
    expect(out[1].RecentWorkingDate).toBe('20260702');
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

  it('리스트 정렬: 기종명 → 호기(숫자) → 생산계획번호, NO(qno) 1..N 재부여 (SP QNo 무시)', () => {
    const r = (o: Partial<RawUnitRow>): RawUnitRow => ({
      QNo: 99, ModelSeq: 1, ModelName: '', SerialNo: '', ProdPlanNo: '',
      ProdPlanSeq: 0, ProdPlanSrtDate: '', ProdPlanEndDate: '', RecentWorkingDate: null, ...o,
    });
    const units = assembleUnits(
      [
        r({ ModelName: 'CP61RZ1', SerialNo: '0068', ProdPlanNo: 'CP900', ProdPlanSeq: 2 }),
        r({ ModelName: 'CP38RZ', SerialNo: '1041', ProdPlanNo: 'CP700', ProdPlanSeq: 3 }),
        r({ ModelName: 'CP38RZ', SerialNo: '0068', ProdPlanNo: 'CP800', ProdPlanSeq: 4 }),
        r({ ModelName: 'CP38RZ', SerialNo: '0068', ProdPlanNo: 'CP100', ProdPlanSeq: 5 }),
      ],
      [],
    );
    // CP38RZ 먼저(호기 0068 두 건은 계획번호 CP100<CP800 순), 그다음 호기 1041; 마지막 CP61RZ1
    expect(units.map((u) => [u.modelName, u.serialNo, u.prodPlanNo])).toEqual([
      ['CP38RZ', '0068', 'CP100'],
      ['CP38RZ', '0068', 'CP800'],
      ['CP38RZ', '1041', 'CP700'],
      ['CP61RZ1', '0068', 'CP900'],
    ]);
    expect(units.map((u) => u.qno)).toEqual([1, 2, 3, 4]); // 항상 number 1..N
  });

  // CP/FE 납기 지연 예측 (2026-07-21 스펙): 리스트 레벨 shipRisk 부착
  it('납기 리스크 부착: shipDate/remainDays/remainStdDays/risk (기준일 고정, shipRisk 승계)', () => {
    const today = new Date(2026, 6, 21); // 2026-07-21
    const r = (seq: number): RawUnitRow => ({
      QNo: 1, ModelSeq: 1, ModelName: 'M', SerialNo: String(seq), ProdPlanNo: `P${seq}`,
      ProdPlanSeq: seq, ProdPlanSrtDate: '', ProdPlanEndDate: '', RecentWorkingDate: null,
    });
    const units = assembleUnits(
      [r(1), r(2), r(3), r(4)],
      [
        // 위험: 잔여 31일 < 남은표준 116.3일 (55,824분/480)
        { ProdPlanSeq: 1, total: 10, done: 2, shipDate: '20260821', remainStdMin: 55824 },
        // 높음: 잔여 42일 − 남은표준 30.0일 = 여유 12 ≥ 3
        { ProdPlanSeq: 2, total: 10, done: 5, shipDate: '20260901', remainStdMin: 14400 },
        // 보통: 잔여 42일 − 남은표준 40.0일 = 여유 2 (0 ≤ 여유 < 3)
        { ProdPlanSeq: 3, total: 10, done: 5, shipDate: '20260901', remainStdMin: 19200 },
        // 판정불가: 비정형 shipDate
        { ProdPlanSeq: 4, total: 10, done: 5, shipDate: '2026', remainStdMin: 480 },
      ],
      today,
    );
    const bySeq = new Map(units.map((u) => [u.prodPlanSeq, u]));
    expect(bySeq.get(1)).toMatchObject({
      shipDate: '20260821', remainDays: 31, remainStdDays: 116.3, risk: '위험',
    });
    expect(bySeq.get(2)).toMatchObject({ remainDays: 42, remainStdDays: 30, risk: '높음' });
    expect(bySeq.get(3)).toMatchObject({ remainDays: 42, remainStdDays: 40, risk: '보통' });
    expect(bySeq.get(4)).toMatchObject({ shipDate: null, remainDays: null, risk: '판정불가' });
    // 진행률 행 자체가 없는 호기(고아) → 판정불가 (기존 0/0 관용구와 정합)
    const orphan = assembleUnits([r(9)], [], today)[0];
    expect(orphan).toMatchObject({ shipDate: null, remainDays: null, remainStdDays: 0, risk: '판정불가' });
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

  it('재계획 다행(동일 공정키 계획행 2개): 표준공수 합산은 공정 단위 1회 — 리스트 배치와 정합 (2026-07-21 게이트 실측)', () => {
    // 공정 11/101/6 이 다른 날짜로 한 번 더 계획됨 (재계획) — 카드 2장, 표준공수는 1회만
    const dup = { ...base.planRows[1], SrtDate: '20260710', SrtTime: '08:00', EndDate: '20260715', EndTime: '17:00' };
    const d = assembleDetail({ ...base, planRows: [...base.planRows, dup] }, new Date(2026, 6, 10));
    expect(d.summary.stdTotalMin).toBe(1080); // 540+540 — 중복행 미가산
    // 미완료 표준: 공정11(error, 540) 1회 + 공정20(null) → 540/480 = 1.1
    expect(d.summary.remainStdDays).toBe(1.1);
    expect(d.summary.shipDate).toBe('20260715'); // 출하예정은 중복행 포함 MAX(EndDate)
    // 투입공수도 공정 단위 1회 — 중복 카드가 같은 실적행(WorkSeq)을 공유하므로 재가산 금지
    expect(d.summary.workTotalMin).toBe(600); // 480(공정10)+120(공정11 1회)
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

  it("'비가동' 공정은 카드·로케이션·작업상세·요약에서 모두 제외", () => {
    const idleProc = {
      PoPProcSeq: 30, ProcTypeSeq: 300, ProcSeq: 12, ProcLocSeq: 3,
      ProcLocName: 'CP_BP_비가동', ProcTypeName: 'CP_BP_비가동', ProcName: 'CP_BP_비가동',
      ProcNo: '4', ToProcNo: '4', SrtDate: '', SrtTime: '', EndDate: '20260830', EndTime: '',
      ModelSeq: 55, ModelName: 'EAP2000', SerialNo: '003', StdWorkMin: 480,
    };
    const d = assembleDetail(
      {
        ...base,
        planRows: [...base.planRows, idleProc],
        workRows: [
          ...base.workRows,
          work({ WorkSeq: 9, PoPProcSeq: 30, ProcTypeSeq: 300, ProcSeq: 12, EndYN: '1' }),
        ],
        workerAggs: [...base.workerAggs, { WorkSeq: 9, workMin: 999 }],
      },
      new Date(2026, 6, 10),
    );
    // 로케이션·요약·작업상세 어디에도 '비가동' 없음, 카운트는 제외 후 기준
    expect(d.locations.map((l) => l.procLocName)).toEqual(['제관', '메인 조립']);
    expect(d.summary.totalProcs).toBe(3); // 비가동 1건 제외
    expect(d.workDetails.some((w) => w.procName.includes('비가동'))).toBe(false);
    expect(d.summary.workTotalMin).toBe(600); // 비가동 999분 미포함
  });
});

describe('isExcludedProc', () => {
  it("공정흐름유형/세부공정/로케이션명 어디든 '비가동' 포함 시 제외", () => {
    expect(isExcludedProc('CP_BP_비가동', 'CP_BP_비가동', 'CP_BP_비가동')).toBe(true);
    expect(isExcludedProc('메인조립', '유압시스템조립', '비가동구역')).toBe(true);
    expect(isExcludedProc('', '설비 비가동 대기', '')).toBe(true);
    expect(isExcludedProc('메인조립', '유압시스템조립', 'CP_BP_메인조립')).toBe(false);
    expect(isExcludedProc(null, null, null)).toBe(false);
  });
});
