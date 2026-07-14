// app/(protected)/monit/waiting/_lib/types.ts
import { z } from "zod";

/** 백엔드 ResponseInterceptor 표준 응답 {success, data} 경계 검증 */
export const divisionSchema = z.enum(["fab", "asm", "unknown"]);

export const locationSchema = z.object({
  procLocSeq: z.number(),
  procLocName: z.string(),
  division: divisionSchema,
});

export const cardSchema = z.object({
  prodPlanSeq: z.number(),
  prodPlanNo: z.string(),
  modelName: z.string(),
  serialNo: z.string(),
  itemName: z.string(),
  procLocSeq: z.number(),
  procSeq: z.number().nullable(),
  procName: z.string(),
  workStatusName: z.string(),
  procError: z.boolean(),
  plannedQty: z.number(),
  completedQty: z.number(),
  lastWorkDate: z.string().nullable(),
  lastWorkProcName: z.string().nullable(),
  startDate: z.string().nullable(),
  waitingDays: z.number().nullable(),
});

export const carryoverSchema = z.object({
  freshWindowDays: z.number(),
  idleCutoffDays: z.number(),
  cutoffYmd: z.string(),
  carryoverLivePlanCount: z.number(),
  fossilPlanCount: z.number(),
  fossilRowCount: z.number(),
});

export const waitingDataSchema = z.object({
  factUnit: z.number(),
  generatedAt: z.string(),
  locations: z.array(locationSchema),
  cards: z.array(cardSchema),
  carryover: carryoverSchema.nullable(),
});

export const waitingResponseSchema = z.object({
  success: z.boolean(),
  data: waitingDataSchema.nullable(),
});

export type Division = z.infer<typeof divisionSchema>;
export type WaitingLocation = z.infer<typeof locationSchema>;
export type WaitingCardData = z.infer<typeof cardSchema>;
export type WaitingCarryover = z.infer<typeof carryoverSchema>;
export type WaitingData = z.infer<typeof waitingDataSchema>;

/** 사업부 옵션 — Phase 0 게이트 FAIL 사업부는 제외하고 사유 주석을 남길 것 */
export const BU_OPTIONS: readonly { factUnit: number; label: string }[] = [
  { factUnit: 4, label: "AT" },
  { factUnit: 2, label: "CP" },
  { factUnit: 3, label: "FE" },
];

export type DivisionFilter = "all" | "fab" | "asm";
