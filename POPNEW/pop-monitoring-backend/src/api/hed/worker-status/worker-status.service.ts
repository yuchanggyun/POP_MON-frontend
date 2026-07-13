import { Injectable } from '@nestjs/common';
import {
  HedWorkerStatusRepository,
  ROW_LIMIT,
  WorkerRowRaw,
} from './worker-status.repository';
import { hmToMinutes, minutesToMh, round1, statusNameOrFallback } from './worker-status.mapper';

export type BuKey = 'fe' | 'cp' | 'at';
const FACT_UNIT: Record<BuKey, number> = { fe: 3, cp: 2, at: 4 };

export interface WorkerStatusRow extends WorkerRowRaw {
  totalHourDec: number | null;
}
export interface WorkerStatusData {
  bu: BuKey;
  factUnit: number;
  from: string;
  to: string;
  summary: {
    totalWorkers: number;
    activeWorkers: number;
    totalHours: number;
    workHours: number;
  };
  rows: WorkerStatusRow[];
  byProcType: Array<{ procTypeName: string; hours: number }>;
  rowCount: number;
  truncated: boolean;
}

@Injectable()
export class HedWorkerStatusService {
  constructor(private readonly repo: HedWorkerStatusRepository) {}

  async getWorkerStatus(bu: BuKey, from: string, to: string): Promise<WorkerStatusData> {
    const factUnit = FACT_UNIT[bu];
    const raw = await this.repo.fetchWorkerStatus(factUnit, from, to);
    const truncated = raw.rows.length > ROW_LIMIT;
    const rows = (truncated ? raw.rows.slice(0, ROW_LIMIT) : raw.rows).map((r) => ({
      ...r,
      empName: r.empName || '(미등록)',
      totalHourDec: round1((hmToMinutes(r.totalHour) ?? 0) / 60),
      workStatusName: statusNameOrFallback(r.workStatusName, r.workStatus),
    }));
    return {
      bu,
      factUnit,
      from,
      to,
      summary: {
        totalWorkers: raw.summary.totalWorkers,
        activeWorkers: raw.summary.activeWorkers,
        totalHours: minutesToMh(raw.summary.totalMinutes),
        workHours: minutesToMh(raw.summary.workMinutes),
      },
      rows,
      byProcType: raw.byProcType.map((p) => ({
        procTypeName: p.procTypeName,
        hours: minutesToMh(p.workMinutes),
      })),
      rowCount: rows.length,
      truncated,
    };
  }
}
