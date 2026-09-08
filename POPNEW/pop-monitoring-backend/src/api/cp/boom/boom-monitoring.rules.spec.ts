import {
  hhmmToMinutes, ymdDiffDays, elapsedMinutes, rawState, isStepRow, WORK_STATUS,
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
