/**
 * 제조리드타임 분석 순수함수 (주간계획 (6), 2026-07-14).
 * 완성 정의 = 완성확인(EVDM_TPDPOPProcTypeChkInfo CompleteYN='1')의 MAX(CompleteDate)
 * — HED 대시보드 준거 (MIN이면 부분공정 조기완성으로 음수화, 실측).
 * 리드타임 = 첫 작업 시작일(MIN WorkingSTDate) → 완성일.
 * 커버리지 실측(2026-07-14): CP=2 143호기(월 10~24 유입) / FE·AT는 완성체크
 * 미적재 각 1호기 — 화면에 커버리지를 정직하게 표기하고, "마지막 활동=완성"
 * 추정은 방치 관행(AT fossil 588플랜) 탓에 채택하지 않는다.
 * 중앙값/P90은 compat100(PERCENTILE_CONT 불가)이라 앱에서 nearest-rank 산출.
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

const round1 = (v: number): number => Math.round(v * 10) / 10;

/* ---------- DB raw row 계약 ---------- */

export interface LeadTimeUnitDbRow {
  ProdPlanSeq: number | null;
  SerialNo: string | null;
  ModelSeq: number | null;
  ModelName: string | null;
  StartDate: string | null;
  CompleteDate: string | null;
  ActualDays: number | null;
  PlannedDays: number | null;
}

/* ---------- 응답 행 ---------- */

export interface LeadTimeUnit {
  prodPlanSeq: number;
  serialNo: string;
  modelSeq: number;
  modelName: string;
  startDate: string;
  completeDate: string;
  /** 완성월 yyyymm (추이 집계 키) */
  completeYm: string;
  actualDays: number;
  plannedDays: number | null;
}

export interface LeadTimeModelSummary {
  modelSeq: number;
  modelName: string;
  units: number;
  avgDays: number;
  medianDays: number;
  p90Days: number;
  maxDays: number;
  /** 계획 리드타임 평균 — 계획일 보유 호기 없으면 null */
  avgPlannedDays: number | null;
  /** 실적-계획 평균 편차 — 계획 없으면 null */
  avgGapDays: number | null;
}

export interface LeadTimeTrendPoint {
  ym: string;
  units: number;
  avgDays: number;
  medianDays: number;
}

export function mapUnitRow(r: LeadTimeUnitDbRow): LeadTimeUnit {
  const completeDate = toStr(r.CompleteDate);
  const planned = r.PlannedDays;
  return {
    prodPlanSeq: toNum(r.ProdPlanSeq),
    serialNo: toStr(r.SerialNo),
    modelSeq: toNum(r.ModelSeq),
    modelName: toStr(r.ModelName),
    startDate: toStr(r.StartDate),
    completeDate,
    completeYm: completeDate.slice(0, 6),
    actualDays: toNum(r.ActualDays),
    plannedDays: planned == null ? null : toNum(planned),
  };
}

/** nearest-rank 백분위 — 입력은 오름차순 정렬 배열 */
export function percentileNearestRank(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[Math.min(rank, sorted.length) - 1];
}

const avg = (nums: number[]): number =>
  nums.length === 0 ? 0 : nums.reduce((s, n) => s + n, 0) / nums.length;

export function summarizeByModel(units: LeadTimeUnit[]): LeadTimeModelSummary[] {
  const byModel = new Map<number, LeadTimeUnit[]>();
  for (const u of units) {
    const list = byModel.get(u.modelSeq);
    if (list) list.push(u);
    else byModel.set(u.modelSeq, [u]);
  }

  const summaries = [...byModel.values()].map((group) => {
    const days = group.map((u) => u.actualDays).sort((a, b) => a - b);
    const planned = group
      .map((u) => u.plannedDays)
      .filter((d): d is number => d != null);
    const avgDays = round1(avg(days));
    const avgPlannedDays = planned.length > 0 ? round1(avg(planned)) : null;
    return {
      modelSeq: group[0].modelSeq,
      modelName: group[0].modelName,
      units: group.length,
      avgDays,
      medianDays: percentileNearestRank(days, 50),
      p90Days: percentileNearestRank(days, 90),
      maxDays: days[days.length - 1],
      avgPlannedDays,
      avgGapDays:
        avgPlannedDays == null ? null : round1(avgDays - avgPlannedDays),
    };
  });

  return summaries.sort(
    (a, b) => b.units - a.units || a.modelName.localeCompare(b.modelName),
  );
}

export function summarizeMonthlyTrend(
  units: LeadTimeUnit[],
): LeadTimeTrendPoint[] {
  const byYm = new Map<string, number[]>();
  for (const u of units) {
    const list = byYm.get(u.completeYm);
    if (list) list.push(u.actualDays);
    else byYm.set(u.completeYm, [u.actualDays]);
  }

  return [...byYm.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([ym, days]) => {
      const sorted = [...days].sort((a, b) => a - b);
      return {
        ym,
        units: sorted.length,
        avgDays: round1(avg(sorted)),
        medianDays: percentileNearestRank(sorted, 50),
      };
    });
}
