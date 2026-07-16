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

/**
 * 표본이 없으면 null. 0으로 위장하면 "0일 만에 끝나는 초고속 공정"으로 오독된다
 * (구화면이 파싱실패·역전을 0으로 접어 평균을 끌어내린 결함의 재발 방지).
 */
const toNumOrNull = (v: unknown): number | null => {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const round1OrNull = (v: unknown): number | null => {
  const n = toNumOrNull(v);
  return n === null ? null : Math.round(n * 10) / 10;
};

/** 실작업분 → 시간(소수 2자리). 표본 없으면 null */
const minToHoursOrNull = (v: unknown): number | null => {
  const n = toNumOrNull(v);
  return n === null ? null : Math.round((n / 60) * 100) / 100;
};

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

/* ==========================================================================
 * 세부공정 축 (2026-07-16 구조 교정)
 *
 * 실적 1행의 단위는 (ProdPlanSeq, PoPProcSeq, ProcTypeSeq, ProcSeq) 4중키다.
 * 구화면은 ProcTypeSeq(=공정흐름) 하나로만 묶어 하위 세부공정을 뭉갰다
 * (CP 메인조립 4단계 → 1행, AT 42단위 → 5행).
 *
 * 축을 3개로 분리한다 — 섞으면 어느 쪽도 못 읽는다:
 *   실작업h  = WorkSeq의 "일별 span 합" 평균 (창내 종료행)
 *              ※ 세션 단순합은 인시(man-hour)다. 작업자 다중 세션이 실재하므로
 *                (실측 1,243 조합 중 470) 붐조립이 15.7h→49.8h로 3배 부풀었다.
 *   리드타임일 = 창내 종료행의 시작~종료 (미종결 미포함)
 *   체류일    = 미종결행의 시작~오늘 (평균에 미합산 — 별도 컬럼)
 *
 * 근거: docs/superpowers/specs/2026-07-16-pop-speed-structure-probe.md
 * ========================================================================== */

/** 60일 무활동 = 화석. 프로젝트 관용구(AT 이월·HED WIP과 동일 기준) */
export const FOSSIL_IDLE_DAYS = 60;

export interface FlowSpeedDbRow {
  ProcTypeSeq: number | null;
  ProcTypeName: string | null;
  stepCount: number | null;
  avgWorkMin: number | null;
  workSampleN: number | null;
  avgLeadDays: number | null;
  maxLeadDays: number | null;
  completedCount: number | null;
  inProgressCount: number | null;
  waitingCount: number | null;
  fossilCount: number | null;
  maxStayDays: number | null;
}

export interface FlowSpeedRow {
  procTypeSeq: number;
  procTypeName: string;
  /** 흐름 하위 세부공정 수 */
  stepCount: number;
  /** 실작업 평균(h) — 표본 없으면 null */
  avgWorkHours: number | null;
  workSampleN: number;
  /** 리드타임 평균(일) — 창내 종료행 기준, 표본 없으면 null */
  avgLeadDays: number | null;
  maxLeadDays: number | null;
  completedCount: number;
  inProgressCount: number;
  /** 대기·중단 (live만 — 화석 제외) */
  waitingCount: number;
  /** 60일 무활동 미종결 (평균·대기에서 분리) */
  fossilCount: number;
  /** live 미종결 최대 체류일 */
  maxStayDays: number | null;
}

export interface FlowStepDbRow {
  procNo: number | null;
  ProcSeq: number | null;
  ProcName: string | null;
  avgWorkMin: number | null;
  workSampleN: number | null;
  avgLeadDays: number | null;
  completedCount: number | null;
  inProgressCount: number | null;
  waitingCount: number | null;
  fossilCount: number | null;
  maxStayDays: number | null;
}

export interface FlowStepRow {
  /** 흐름도 순서 (_TPDPOPProcTypeItem.ProcNo) */
  procNo: number;
  procSeq: number;
  procName: string;
  avgWorkHours: number | null;
  workSampleN: number;
  avgLeadDays: number | null;
  completedCount: number;
  inProgressCount: number;
  waitingCount: number;
  fossilCount: number;
  maxStayDays: number | null;
}

export interface StepUnitDbRow {
  SerialNo: string | null;
  model: string | null;
  WorkStatus: number | null;
  WorkingSTDate: string | null;
  stayDays: number | null;
  idleDays: number | null;
  isFossil: number | null;
}

export interface StepUnitRow {
  serialNo: string;
  model: string;
  status: 'inProgress' | 'waiting';
  workingStDate: string;
  stayDays: number;
  /** 마지막 활동 이후 경과일 */
  idleDays: number;
  isFossil: boolean;
}

export const mapFlowSpeedRow = (r: FlowSpeedDbRow): FlowSpeedRow => ({
  procTypeSeq: toNum(r.ProcTypeSeq),
  procTypeName: toStr(r.ProcTypeName),
  stepCount: toNum(r.stepCount),
  avgWorkHours: minToHoursOrNull(r.avgWorkMin),
  workSampleN: toNum(r.workSampleN),
  avgLeadDays: round1OrNull(r.avgLeadDays),
  maxLeadDays: toNumOrNull(r.maxLeadDays),
  completedCount: toNum(r.completedCount),
  inProgressCount: toNum(r.inProgressCount),
  waitingCount: toNum(r.waitingCount),
  fossilCount: toNum(r.fossilCount),
  maxStayDays: toNumOrNull(r.maxStayDays),
});

export const mapFlowStepRow = (r: FlowStepDbRow): FlowStepRow => ({
  procNo: toNum(r.procNo),
  procSeq: toNum(r.ProcSeq),
  procName: toStr(r.ProcName),
  avgWorkHours: minToHoursOrNull(r.avgWorkMin),
  workSampleN: toNum(r.workSampleN),
  avgLeadDays: round1OrNull(r.avgLeadDays),
  completedCount: toNum(r.completedCount),
  inProgressCount: toNum(r.inProgressCount),
  waitingCount: toNum(r.waitingCount),
  fossilCount: toNum(r.fossilCount),
  maxStayDays: toNumOrNull(r.maxStayDays),
});

export const mapStepUnitRow = (r: StepUnitDbRow): StepUnitRow => ({
  serialNo: toStr(r.SerialNo),
  model: toStr(r.model),
  status:
    toNum(r.WorkStatus) === WORK_STATUS_IN_PROGRESS ? 'inProgress' : 'waiting',
  workingStDate: toStr(r.WorkingSTDate),
  stayDays: toNum(r.stayDays),
  idleDays: toNum(r.idleDays),
  isFossil: toNum(r.isFossil) === 1,
});
