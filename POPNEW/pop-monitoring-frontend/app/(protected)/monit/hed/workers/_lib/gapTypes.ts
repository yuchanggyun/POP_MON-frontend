// app/(protected)/monit/hed/workers/_lib/gapTypes.ts — 백엔드 TimeGapData DTO 미러
import type { BuKey } from "./types";

export type GapStatus = "missing" | "short" | "normal" | "over";

export interface TimeGapRow {
  empSeq: number;
  empName: string;
  deptSeq: number;
  deptName: string;
  minutes: number | null;
  minutesText: string;
  gapMinutes: number;
  status: GapStatus;
  active: boolean;
}

export interface TimeGapSummary {
  rosterCount: number;
  activeCount: number;
  dormantCount: number;
  missingCount: number;
  shortCount: number;
  gapHours: number;
  registeredCount: number;
}

export interface TimeGapData {
  bu: BuKey;
  factUnit: number;
  date: string;
  stdMinutes: number;
  summary: TimeGapSummary;
  flags: { nonWorkingDay: boolean; lowActivity: boolean };
  rows: TimeGapRow[];
}
