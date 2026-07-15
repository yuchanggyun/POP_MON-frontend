// app/(protected)/monit/hed/workers/_lib/gapApi.ts
import { z } from "zod";
import type { BuKey } from "./types";
import type { TimeGapData } from "./gapTypes";

const rowSchema = z.object({
  empSeq: z.number(),
  empName: z.string(),
  deptSeq: z.number(),
  deptName: z.string(),
  minutes: z.number().nullable(),
  minutesText: z.string(),
  gapMinutes: z.number(),
  status: z.enum(["missing", "short", "normal", "over"]),
  active: z.boolean(),
});
const dataSchema = z.object({
  bu: z.enum(["fe", "cp", "at"]),
  factUnit: z.number(),
  date: z.string(),
  stdMinutes: z.number(),
  summary: z.object({
    rosterCount: z.number(),
    activeCount: z.number(),
    dormantCount: z.number(),
    missingCount: z.number(),
    shortCount: z.number(),
    gapHours: z.number(),
    registeredCount: z.number(),
  }),
  flags: z.object({ nonWorkingDay: z.boolean(), lowActivity: z.boolean() }),
  rows: z.array(rowSchema),
});
const responseSchema = z.object({
  success: z.boolean(),
  data: dataSchema.nullable(),
});

export interface TimeGapParams {
  bu: BuKey;
  date: string; // YYYYMMDD
}

export const fetchTimeGap = async (
  params: TimeGapParams,
  apiBaseOverride: string | null,
): Promise<TimeGapData> => {
  const apiUrl = apiBaseOverride || process.env.NEXT_PUBLIC_API_URL || "";
  const response = await fetch(
    `${apiUrl}/api/hed/worker-status/time-gap?bu=${params.bu}&date=${params.date}`,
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
