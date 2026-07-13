// app/(protected)/monit/hed/_lib/types.ts
export type BuKey = "fe" | "cp";

export interface HedKpi {
  targetUnits: number;
  shippedUnits: number;
  achieveRate: number | null;
  avgLeadDays: number | null;
  completionRate: number | null;
  procErrorCount: number;
  cumulativeManDays: number;
}
export interface TrendPoint {
  month: number;
  current: number;
  previous: number;
}
export interface LeadtimeWorstRow {
  modelSeq: number;
  modelName: string;
  units: number;
  stdLeadDays: number | null;
  actLeadDays: number | null;
  achieveRate: number | null;
}
export interface ProcErrorTypeRow {
  stopType: number;
  typeName: string;
  cnt: number;
  lossHours: number;
  ratio: number | null;
}
export interface HedDashboard {
  bu: BuKey;
  factUnit: number;
  year: number;
  kpi: HedKpi;
  trend: TrendPoint[];
  leadtimeWorst: LeadtimeWorstRow[];
  procErrorTypes: ProcErrorTypeRow[];
}
