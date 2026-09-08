// app/(protected)/monit/_shared/_lib/types.ts

export type ProcStatus = "in_progress" | "waiting" | "wip" | "error" | "completed";

export type ProcData = {
  model: string;
  serialNo: string;
  processName: string;
  startTime: string;
  workerCount: number;
  inputHours: number;
  workers: string[];
  status?: ProcStatus;
  waitingDays?: string;
};

export type ProcRow = Record<string, ProcData | string | null>;

export type WorkerHours = {
  name: string;
  hours: number;
};

export type ProcessDef = {
  key: string;
  title: string;
  accent: string;
  tint: string;
};

export type GridStats = {
  totalWorkers: number;
  totalHours: number;
  activeProcs: number;
  standardManHours: number;
  workerHoursArray: WorkerHours[];
};

export type GridStatus = "live" | "updating" | "paused";
