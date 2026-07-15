/**
 * 생산속도 분석 row 매퍼 순수함수 (구버전 :3001 kpi-dashboard/bottleneck-analysis 이식).
 * 전부 트림·숫자 안전화 (in-rate mapDelayRow 관용구).
 * 진행중 판정: WorkStatus=2000278001 (구버전 `=1`은 죽은 조건 — 프로브 실측
 * docs/superpowers/specs/2026-07-14-pop-speed-probe.md §1)
 */

const toNum = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const toStr = (v: unknown): string => {
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return '';
};

/** 구버전 응답 가공과 동일한 소수 1자리 반올림 */
const round1 = (v: unknown): number => Math.round(toNum(v) * 10) / 10;

export const WORK_STATUS_IN_PROGRESS = 2000278001;

/* ---------- DB raw row 계약 ---------- */

export interface CycleTimeDbRow {
  ProcTypeSeq: number | null;
  ProcTypeName: string | null;
  avgHours: number | null;
  sampleN: number | null;
}

export interface BottleneckDbRow {
  ProcTypeSeq: number | null;
  ProcTypeName: string | null;
  avgWorkingDays: number | null;
  maxWorkingDays: number | null;
  waitingCount: number | null;
  inProgressCount: number | null;
  completedCount: number | null;
  totalCount: number | null;
}

export interface WeeklyTrendDbRow {
  ProcTypeName: string | null;
  weekNum: number | null;
  weekYear: number | null;
  weekStart: string | null;
  avgWorkingDays: number | null;
  completedCount: number | null;
}

export interface WaitingDetailDbRow {
  SerialNo: string | null;
  model: string | null;
  WorkStatus: number | null;
  WorkingSTDate: string | null;
  waitingDays: number | null;
}

export interface DistributionDbRow {
  bucket: string | null;
  count: number | null;
}

/* ---------- 응답 행 ---------- */

export interface CycleTimeRow {
  procTypeSeq: number;
  procTypeName: string;
  avgHours: number;
  sampleN: number;
}

export interface BottleneckRow {
  procTypeSeq: number;
  procTypeName: string;
  avgWorkingDays: number;
  maxWorkingDays: number;
  /** 대기·중단 (0/NULL 미시작 + 2000278002 작업중단 + 2000278005 비가동행) */
  waitingCount: number;
  /** 작업중 (2000278001) */
  inProgressCount: number;
  /** 종료 (2000278003 자동종료 + 2000278004 작업완료) */
  completedCount: number;
  totalCount: number;
}

export interface WeeklyTrendRow {
  procTypeName: string;
  weekNum: number;
  weekYear: number;
  weekStart: string;
  avgWorkingDays: number;
  completedCount: number;
}

export interface WaitingDetailRow {
  serialNo: string;
  model: string;
  status: 'inProgress' | 'waiting';
  workingStDate: string;
  waitingDays: number;
}

export interface DistributionRow {
  bucket: string;
  count: number;
}

/**
 * 완성 로트 (DailyWork 전공정완료 기반).
 * 완성확인(ChkInfo)이 CP 전용 관행이라 AT/특장은 이 지표로 완성을 표현한다
 * (조사: docs/superpowers/specs/2026-07-15-pop-data-reliability-investigation.md §B).
 */
export interface CompletedLotDbRow {
  ProdPlanSeq: number | null;
  ModelName: string | null;
  SerialNo: string | null;
  /** 마지막 공정완료일 yyyymmdd */
  CompleteDate: string | null;
}

export interface CompletedLotRow {
  prodPlanSeq: number;
  modelName: string;
  serialNo: string;
  completeDate: string;
}

/* ---------- 매퍼 ---------- */

export const mapCycleTimeRow = (r: CycleTimeDbRow): CycleTimeRow => ({
  procTypeSeq: toNum(r.ProcTypeSeq),
  procTypeName: toStr(r.ProcTypeName),
  avgHours: toNum(r.avgHours),
  sampleN: toNum(r.sampleN),
});

export const mapBottleneckRow = (r: BottleneckDbRow): BottleneckRow => ({
  procTypeSeq: toNum(r.ProcTypeSeq),
  procTypeName: toStr(r.ProcTypeName),
  avgWorkingDays: round1(r.avgWorkingDays),
  maxWorkingDays: toNum(r.maxWorkingDays),
  waitingCount: toNum(r.waitingCount),
  inProgressCount: toNum(r.inProgressCount),
  completedCount: toNum(r.completedCount),
  totalCount: toNum(r.totalCount),
});

export const mapWeeklyTrendRow = (r: WeeklyTrendDbRow): WeeklyTrendRow => ({
  procTypeName: toStr(r.ProcTypeName),
  weekNum: toNum(r.weekNum),
  weekYear: toNum(r.weekYear),
  weekStart: toStr(r.weekStart),
  avgWorkingDays: round1(r.avgWorkingDays),
  completedCount: toNum(r.completedCount),
});

export const mapWaitingDetailRow = (
  r: WaitingDetailDbRow,
): WaitingDetailRow => ({
  serialNo: toStr(r.SerialNo),
  model: toStr(r.model),
  status:
    toNum(r.WorkStatus) === WORK_STATUS_IN_PROGRESS ? 'inProgress' : 'waiting',
  workingStDate: toStr(r.WorkingSTDate),
  waitingDays: toNum(r.waitingDays),
});

export const mapDistributionRow = (r: DistributionDbRow): DistributionRow => ({
  bucket: toStr(r.bucket),
  count: toNum(r.count),
});

export const mapCompletedLotRow = (r: CompletedLotDbRow): CompletedLotRow => ({
  prodPlanSeq: toNum(r.ProdPlanSeq),
  modelName: toStr(r.ModelName),
  serialNo: toStr(r.SerialNo),
  completeDate: toStr(r.CompleteDate),
});
