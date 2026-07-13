// app/(protected)/monit/hed/workers/_lib/api.ts
import { z } from "zod";
import type { BuKey, WorkerStatusData } from "./types";

const summarySchema = z.object({
  totalWorkers: z.number(),
  activeWorkers: z.number(),
  totalHours: z.number(),
  workHours: z.number(),
});
const rowSchema = z.object({
  workingDate: z.string(),
  empSeq: z.number(),
  empName: z.string(),
  serialNo: z.string(),
  procTypeName: z.string(),
  procName: z.string(),
  hourFr: z.string(),
  hourTo: z.string(),
  totalHour: z.string(),
  totalHourDec: z.number().nullable(),
  workStatus: z.number(),
  workStatusName: z.string(),
});
const procTypeSchema = z.object({ procTypeName: z.string(), hours: z.number() });
const dataSchema = z.object({
  bu: z.enum(["fe", "cp", "at"]),
  factUnit: z.number(),
  from: z.string(),
  to: z.string(),
  summary: summarySchema,
  rows: z.array(rowSchema),
  byProcType: z.array(procTypeSchema),
  rowCount: z.number(),
  truncated: z.boolean(),
});
const responseSchema = z.object({
  success: z.boolean(),
  data: dataSchema.nullable(),
});

export interface WorkerStatusParams {
  bu: BuKey;
  from: string; // YYYYMMDD
  to: string; // YYYYMMDD
}

export const fetchWorkerStatus = async (
  params: WorkerStatusParams,
  apiBaseOverride: string | null,
): Promise<WorkerStatusData> => {
  const apiUrl = apiBaseOverride || process.env.NEXT_PUBLIC_API_URL || "";
  const response = await fetch(
    `${apiUrl}/api/hed/worker-status?bu=${params.bu}&from=${params.from}&to=${params.to}`,
    { cache: "no-store" },
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload: unknown = await response.json();
  const parsed = responseSchema.parse(payload);
  if (!parsed.success || !parsed.data) {
    throw new Error("API returned success=false");
  }
  return parsed.data;
};
