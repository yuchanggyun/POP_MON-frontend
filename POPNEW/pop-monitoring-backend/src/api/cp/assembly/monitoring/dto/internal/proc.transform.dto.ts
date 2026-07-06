import type { ProcProcessName } from 'src/api/cp/assembly/constants/proc-map.const';

export interface MonitoringParsedProcDto {
  model: string;
  serialNo: string;
  processName: string;
  startTime: string;
  workerCount: number;
  inputHours: number;
  workers: string[];
  status?: string;
  endTime?: string | null;
  waitingDays?: number | null;
}

export type MonitoringProcRowsByProcessDto = Record<
  ProcProcessName,
  MonitoringParsedProcDto[]
>;
