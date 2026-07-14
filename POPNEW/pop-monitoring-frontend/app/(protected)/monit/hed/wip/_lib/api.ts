// app/(protected)/monit/hed/wip/_lib/api.ts
import { z } from "zod";
import type { BuKey, WipData } from "./types";

const unitSchema = z.object({
  prodPlanSeq: z.number(),
  model: z.string(),
  serialNo: z.string(),
  lastActDate: z.string(),
  staleDays: z.number(),
  fossil: z.boolean(),
});
const locationSchema = z.object({
  procLocSeq: z.number(),
  procLocName: z.string(),
  group: z.enum(["jegwan", "assembly"]),
  units: z.array(unitSchema),
});
const dataSchema = z.object({
  bu: z.enum(["fe", "cp", "at"]),
  bizUnit: z.number(),
  factUnit: z.number(),
  generatedAt: z.string(),
  summary: z.object({
    liveUnits: z.number(),
    fossilUnits: z.number(),
    unmappedUnits: z.number(),
  }),
  locations: z.array(locationSchema),
});
const responseSchema = z.object({
  success: z.boolean(),
  data: dataSchema.nullable(),
});

export const fetchWip = async (
  bu: BuKey,
  apiBaseOverride: string | null,
): Promise<WipData> => {
  const apiUrl = apiBaseOverride || process.env.NEXT_PUBLIC_API_URL || "";
  const response = await fetch(`${apiUrl}/api/hed/wip?bu=${bu}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload: unknown = await response.json();
  const parsed = responseSchema.parse(payload);
  if (!parsed.success || !parsed.data) {
    throw new Error("API returned success=false");
  }
  return parsed.data;
};
