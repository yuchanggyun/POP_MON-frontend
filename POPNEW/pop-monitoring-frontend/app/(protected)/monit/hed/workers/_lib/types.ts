// app/(protected)/monit/hed/workers/_lib/types.ts — 백엔드 WorkerStatusData DTO 미러
export type BuKey = "fe" | "cp" | "at";

export interface WorkerStatusSummary {
  totalWorkers: number;
  activeWorkers: number;
  totalHours: number;
  workHours: number;
}

export interface WorkerStatusRow {
  workingDate: string;
  empSeq: number;
  empName: string;
  serialNo: string;
  procTypeName: string;
  procName: string;
  hourFr: string;
  hourTo: string;
  totalHour: string;
  totalHourDec: number | null;
  workStatus: number;
  workStatusName: string;
}

export interface ProcTypeHours {
  procTypeName: string;
  hours: number;
}

export interface WorkerStatusData {
  bu: BuKey;
  factUnit: number;
  from: string;
  to: string;
  summary: WorkerStatusSummary;
  rows: WorkerStatusRow[];
  byProcType: ProcTypeHours[];
  rowCount: number;
  truncated: boolean;
}
