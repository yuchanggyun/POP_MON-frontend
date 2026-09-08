// app/(protected)/monit/fe/jegwan/_lib/utils.ts

import type { GridStats } from "../../../_shared/_lib/types";
import type { JegwanSummary } from "./types";
import { STANDARD_WORK_HOURS } from "./constants";

/** 제관 요약 → TopBar GridStats (기준공수 = 인원 × 8.5h) */
export const toGridStats = (summary: JegwanSummary): GridStats => ({
  totalWorkers: summary.workers,
  totalHours: summary.totalHours,
  activeProcs: summary.activeZones,
  standardManHours: summary.workers * STANDARD_WORK_HOURS,
  workerHoursArray: [],
});

/** YYYYMMDD → YYYY-MM-DD */
export const toDashDate = (ymd: string): string =>
  ymd.length === 8 ? `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}` : ymd;
