// app/(protected)/monit/cp/_lib/utils.ts

import type { ProcData, ProcRow, GridStats, WorkerHours } from "./types";
import { PROCESS_DEFS, STANDARD_WORK_HOURS } from "./constants";

const PROCESS_KEYS = PROCESS_DEFS.map((proc) => proc.key);

export const isProcData = (value: ProcRow[string]): value is ProcData =>
  !!value && typeof value === "object" && "model" in value;

export const isLineId = (value: string | number | null | undefined) =>
  typeof value === "number" ||
  (typeof value === "string" && value.trim() !== "" && !Number.isNaN(Number(value)));

export const calculateStatsForKeys = (
  rows: ProcRow[],
  processKeys: string[],
): GridStats => {
  const namedWorkers = new Set<string>();
  let unnamedWorkers = 0;
  let totalHours = 0;
  let activeProcs = 0;
  const workerHours = new Map<string, number>();

  rows.forEach((row) => {
    processKeys.forEach((procKey) => {
      const cell = row?.[procKey];
      if (!isProcData(cell)) return;

      activeProcs += 1;
      totalHours += cell.inputHours || 0;

      if (cell.workers && cell.workers.length > 0) {
        cell.workers.forEach((name) => {
          if (name) namedWorkers.add(name);
        });
      } else if (cell.workerCount > 0) {
        unnamedWorkers += cell.workerCount;
      }

      if (cell.workers && cell.workers.length > 0 && cell.inputHours > 0) {
        const perWorker = cell.inputHours / cell.workers.length;
        cell.workers.forEach((name) => {
          workerHours.set(name, (workerHours.get(name) || 0) + perWorker);
        });
      }
    });
  });

  const totalWorkers = namedWorkers.size + unnamedWorkers;
  const standardManHours = totalWorkers * STANDARD_WORK_HOURS;
  const workerHoursArray: WorkerHours[] = Array.from(workerHours.entries())
    .map(([name, hours]) => ({ name, hours }))
    .sort((a, b) => b.hours - a.hours);

  return {
    totalWorkers,
    totalHours,
    activeProcs,
    standardManHours,
    workerHoursArray,
  };
};

export const calculateStats = (rows: ProcRow[]): GridStats =>
  calculateStatsForKeys(rows, PROCESS_KEYS);

export const formatTime = (date: Date | null): string => {
  if (!date) return "-";
  return new Intl.DateTimeFormat("ko-KR", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
};
