import {
  hhmmToMinutes, ymdDiffDays, elapsedMinutes, rawState, isStepRow, WORK_STATUS, buildBoard,
  type BoomRawRow,
} from './boom-monitoring.rules';

export const row = (o: Partial<BoomRawRow>): BoomRawRow => ({
  VirtOrderSeq: 1, VirtOrderNo: 'VCP1', TemplateSeq: 75, ModelName: 'CP61RZ_붐제관', SerialNo: '0086',
  OrderPlanSrt: '20260901', OrderPlanEnd: '20260930', Remark: null,
  ProcLocSeq: 97, ProcTypeSeq: 325, ProcTypeProcNo: 1, ProcTypeProcNoRaw: '1', ProcName: '1단 붐제관',
  PlanSrtDate: '20260901', PlanEndDate: '20260903',
  WorkStatus: null, WorkingSTDate: null, WorkingSTTime: null, WorkingENDDate: null, WorkingENDTime: null,
  EndYN: null, ToTWorkerCNT: null, ToTWorkTime: null,
  ...o,
});

describe('파서', () => {
  it('HH:MM → 분, 100시간 초과 허용, 비정상은 null', () => {
    expect(hhmmToMinutes('01:30')).toBe(90);
    expect(hhmmToMinutes('137:40')).toBe(8260);
    expect(hhmmToMinutes(' 0:05 ')).toBe(5);
    expect(hhmmToMinutes(null)).toBeNull();
    expect(hhmmToMinutes('')).toBeNull();
    expect(hhmmToMinutes('abc')).toBeNull();
  });
  it('YYYYMMDD 일수 차이', () => {
    expect(ymdDiffDays('20260901', '20260908')).toBe(7);
    expect(ymdDiffDays('20260908', '20260901')).toBe(-7);
    expect(ymdDiffDays('20251231', '20260101')).toBe(1);
  });
  it('경과 분 — 시작 일시부터 asOf 까지, 시작 정보가 없으면 null', () => {
    const asOf = new Date('2026-09-08T10:30:00+09:00');
    expect(elapsedMinutes(asOf, '20260908', '0900')).toBe(90);
    expect(elapsedMinutes(asOf, '20260907', '2300')).toBe(690);
    expect(elapsedMinutes(asOf, null, '0900')).toBeNull();
    expect(elapsedMinutes(asOf, '20260908', null)).toBe(630); // 시각 없으면 그날 00:00 기준
    expect(elapsedMinutes(asOf, ' 20260908 ', ' 0900 ')).toBe(90); // 공백 trim 필요
    expect(elapsedMinutes(asOf, '20260908', '900')).toBeNull(); // 비정형 3자리 — 추정 금지
    expect(elapsedMinutes(asOf, '20260908', '090000')).toBe(90); // 6자리면 첫 4자 (HHMM)
    expect(elapsedMinutes(asOf, '20260908', '')).toBe(630); // 빈 문자열 = 00:00
  });
});

describe('셀 원상태', () => {
  it('EndYN=1 은 WorkStatus 와 무관하게 done', () => {
    expect(rawState(row({ EndYN: '1', WorkStatus: WORK_STATUS.RUNNING }))).toBe('done');
  });
  it('작업완료·자동종료 = done, 작업중 = running, 중단·비가동 = stopped, 실적 없음 = none', () => {
    expect(rawState(row({ WorkStatus: WORK_STATUS.DONE, EndYN: '0' }))).toBe('done');
    expect(rawState(row({ WorkStatus: WORK_STATUS.AUTO_END }))).toBe('done');
    expect(rawState(row({ WorkStatus: WORK_STATUS.RUNNING }))).toBe('running');
    expect(rawState(row({ WorkStatus: WORK_STATUS.STOPPED }))).toBe('stopped');
    expect(rawState(row({ WorkStatus: WORK_STATUS.IDLE }))).toBe('stopped');
    expect(rawState(row({}))).toBe('none');
    expect(rawState(row({ WorkStatus: 0 }))).toBe('none');
  });
});

describe('단 행 판정', () => {
  it('호기 지시는 1~6 만, 붐조립 280 제외, 세트 지시는 순번 무관', () => {
    expect(isStepRow(row({ ProcTypeProcNo: 6 }))).toBe(true);
    expect(isStepRow(row({ ProcTypeProcNo: 7, ProcName: '비파괴검사' }))).toBe(false);
    expect(isStepRow(row({ ProcTypeProcNo: null, ProcTypeProcNoRaw: 'A' }))).toBe(false);
    expect(isStepRow(row({ ProcTypeProcNo: 1, ProcTypeSeq: 280 }))).toBe(false);
    expect(isStepRow(row({ TemplateSeq: 76, ProcLocSeq: 104, ProcTypeProcNo: 1 }))).toBe(true);
    expect(isStepRow(row({ ProcLocSeq: 999, ProcTypeProcNo: 1 }))).toBe(false); // 흐름 밖 구역
  });
});

const CTX = { asOf: new Date('2026-09-08T10:00:00+09:00'), todayYmd: '20260908', dateYmd: '20260908' };

describe('buildBoard — 호기·셀 조립', () => {
  it('계획 단수는 그 지시의 최대 단, 검사·붐조립 행은 dropped 로 센다', () => {
    const rows = [
      row({ ProcTypeProcNo: 1 }), row({ ProcTypeProcNo: 2 }), row({ ProcTypeProcNo: 3 }),
      row({ ProcTypeProcNo: 7, ProcName: '비파괴' }),
      row({ ProcTypeProcNo: 1, ProcTypeSeq: 280, ProcLocSeq: 97 }),
    ];
    const b = buildBoard(rows, CTX);
    expect(b.units).toHaveLength(1);
    expect(b.units[0]).toMatchObject({ orderSeq: 1, model: 'CP61RZ_붐제관', serial: '0086', isSet: false, steps: 3 });
    expect(b.cells).toHaveLength(3);
    expect(b.dropped).toBe(2);
  });

  it('첫 구역(제관)의 대기는 계획 시작일 기준, 미래면 0일 예정', () => {
    const b = buildBoard([row({ PlanSrtDate: '20260901' }), row({ ProcTypeProcNo: 2, PlanSrtDate: '20260910' })], CTX);
    const c1 = b.cells.find((c) => c.step === 1)!;
    expect(c1).toMatchObject({ state: 'waiting', waitDays: 7, waitBasis: 'plan' });
    const c2 = b.cells.find((c) => c.step === 2)!;
    expect(c2).toMatchObject({ state: 'waiting', waitDays: 0, waitBasis: 'plan', planFuture: true });
  });

  it('선행 구역 그 단이 완료면 완료일 기준 대기, 미완이면 blocked', () => {
    const rows = [
      row({ ProcLocSeq: 97, ProcTypeProcNo: 1, WorkStatus: WORK_STATUS.DONE, WorkingSTDate: '20260901', WorkingENDDate: '20260903' }),
      row({ ProcLocSeq: 98, ProcTypeProcNo: 1 }),
      row({ ProcLocSeq: 97, ProcTypeProcNo: 2 }),
      row({ ProcLocSeq: 98, ProcTypeProcNo: 2 }),
    ];
    const b = buildBoard(rows, CTX);
    const w = b.cells.find((c) => c.zone === 98 && c.step === 1)!;
    expect(w).toMatchObject({ state: 'waiting', waitDays: 5, waitBasis: 'prev' });
    const bl = b.cells.find((c) => c.zone === 98 && c.step === 2)!;
    expect(bl).toMatchObject({ state: 'blocked', waitDays: null, waitBasis: null });
  });

  it('선행이 EndYN 만 세워 완료일이 없으면 계획 시작일로 폴백', () => {
    const rows = [
      row({ ProcLocSeq: 97, ProcTypeProcNo: 1, EndYN: '1', WorkStatus: WORK_STATUS.RUNNING }),
      row({ ProcLocSeq: 98, ProcTypeProcNo: 1, PlanSrtDate: '20260906' }),
    ];
    const c = buildBoard(rows, CTX).cells.find((x) => x.zone === 98)!;
    expect(c).toMatchObject({ state: 'waiting', waitDays: 2, waitBasis: 'plan' });
  });

  it('작업중 셀 — 인원·경과분·doneToday, 완료 셀 — workMin 은 HH:MM 에서', () => {
    const rows = [
      row({ ProcTypeProcNo: 1, WorkStatus: WORK_STATUS.RUNNING, WorkingSTDate: '20260908', WorkingSTTime: '0900', ToTWorkerCNT: 2 }),
      row({ ProcTypeProcNo: 2, WorkStatus: WORK_STATUS.DONE, WorkingSTDate: '20260908', WorkingENDDate: '20260908', ToTWorkTime: '02:30' }),
      row({ ProcTypeProcNo: 3, WorkStatus: WORK_STATUS.DONE, WorkingENDDate: '20260901', ToTWorkTime: null }),
    ];
    const b = buildBoard(rows, CTX);
    expect(b.cells.find((c) => c.step === 1)).toMatchObject({ state: 'running', workerCnt: 2, workMin: 60, doneToday: false });
    expect(b.cells.find((c) => c.step === 2)).toMatchObject({ state: 'done', workMin: 150, doneToday: true, actSt: '20260908', actEnd: '20260908' });
    expect(b.cells.find((c) => c.step === 3)).toMatchObject({ state: 'done', workMin: null, doneToday: false });
  });

  it('세트 지시 — step null, 절단가공은 절단 완료일 기준', () => {
    const rows = [
      row({ VirtOrderSeq: 9, TemplateSeq: 76, SerialNo: 'K0086~0087', ProcLocSeq: 104, ProcTypeSeq: 332, ProcTypeProcNo: 1,
        WorkStatus: WORK_STATUS.DONE, WorkingENDDate: '20260905' }),
      row({ VirtOrderSeq: 9, TemplateSeq: 76, SerialNo: 'K0086~0087', ProcLocSeq: 105, ProcTypeSeq: 333, ProcTypeProcNo: 1 }),
    ];
    const b = buildBoard(rows, CTX);
    expect(b.units[0]).toMatchObject({ isSet: true, steps: null, serial: 'K0086~0087' });
    expect(b.cells.map((c) => c.step)).toEqual([null, null]);
    expect(b.cells.find((c) => c.zone === 105)).toMatchObject({ state: 'waiting', waitDays: 3, waitBasis: 'prev' });
  });

  it('같은 (구역,단) 중복 행은 done 우선으로 접고 dropped 로 센다 — 행 순서 무관', () => {
    const done = row({ ProcLocSeq: 97, ProcTypeProcNo: 1, WorkStatus: WORK_STATUS.DONE, WorkingENDDate: '20260903' });
    const none = row({ ProcLocSeq: 97, ProcTypeProcNo: 1 });
    const next = row({ ProcLocSeq: 98, ProcTypeProcNo: 1 });
    for (const rows of [[none, done, next], [done, none, next]]) {
      const b = buildBoard(rows, CTX);
      expect(b.cells.filter((c) => c.zone === 97)).toHaveLength(1);
      expect(b.cells.find((c) => c.zone === 97)?.state).toBe('done');
      expect(b.cells.find((c) => c.zone === 98)).toMatchObject({ state: 'waiting', waitDays: 5, waitBasis: 'prev' });
      expect(b.dropped).toBe(1);
    }
  });
});
