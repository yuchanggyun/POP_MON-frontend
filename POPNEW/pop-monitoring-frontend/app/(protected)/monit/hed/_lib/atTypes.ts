import type { TrendPoint } from "./types";

export interface AtKpi {
  planQty: number;
  doneQty: number;
  achieveRate: number | null;
  lotsTotal: number;
  lotsDone: number;
  lotsActive: number;
  lotsWaiting: number;
  avgLotLeadDays: number | null;
  procErrorCount: number;
  cumulativeManDays: number;
}

export interface AtLeadtimeWorstRow {
  modelSeq: number;
  modelName: string;
  lots: number;
  planDays: number | null;
  actDays: number | null;
  achieveRate: number | null;
}

export interface AtDelayedLotRow {
  prodPlanSeq: number;
  prodPlanNo: string;
  modelName: string;
  planQty: number;
  doneQty: number;
  progressRate: number | null;
  delayDays: number;
}

export interface AtDashboard {
  bu: "at";
  factUnit: number;
  year: number;
  kpi: AtKpi;
  trend: TrendPoint[];
  leadtimeWorst: AtLeadtimeWorstRow[];
  delayedLots: AtDelayedLotRow[];
}
