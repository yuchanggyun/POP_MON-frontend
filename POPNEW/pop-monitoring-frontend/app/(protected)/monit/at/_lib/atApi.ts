// app/(protected)/monit/at/_lib/atApi.ts

import { z } from "zod";
import { FACT_UNIT } from "./constants";
import type { AtGridRow, AtProcStatus, AtWorkTimeRow } from "./types";

/** 백엔드 ResponseInterceptor 표준 응답 {success, data, meta} 경계 검증 */
const gridRowSchema = z.record(
  z.string(),
  z.union([z.string(), z.number(), z.null()]),
);

const gridResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(gridRowSchema).nullable(),
});

const locationSchema = z.object({
  procLocSeq: z.number(),
  procLocName: z.string(),
});

const planRowSchema = z.object({
  prodPlanSeq: z.number(),
  prodPlanNo: z.string(),
  procLocSeq: z.number(),
  modelSeq: z.number(),
  modelName: z.string(),
  serialNo: z.string(),
  itemSeq: z.number().nullable(),
  itemNo: z.string(),
  itemName: z.string(),
  plannedQty: z.number(),
  actualQty: z.number(),
  workStatusName: z.string(),
});

const procRowSchema = z.object({
  prodPlanSeq: z.number(),
  prodPlanNo: z.string(),
  procLocSeq: z.number(),
  modelSeq: z.number(),
  modelName: z.string(),
  serialNo: z.string(),
  procTypeProcNo: z.string().nullable(),
  procTypeSeq: z.number().nullable(),
  procTypeName: z.string(),
  procSeq: z.number().nullable(),
  procName: z.string(),
  workStatusName: z.string(),
  procError: z.boolean(),
  workingStDate: z.string().nullable(),
  workingEndDate: z.string().nullable(),
  startDate: z.string().nullable(),
  totalWorkingHour: z.string().nullable(),
  plannedQty: z.number(),
  completedQty: z.number(),
});

const procStatusSchema = z.object({
  generatedAt: z.string(),
  windowStart: z.string(),
  windowEnd: z.string(),
  locations: z.array(locationSchema),
  plans: z.array(planRowSchema),
  procs: z.array(procRowSchema),
});

const procStatusResponseSchema = z.object({
  success: z.boolean(),
  data: procStatusSchema.nullable(),
});

const workTimeRowSchema = z.object({
  workSeq: z.number(),
  prodPlanSeq: z.number(),
  prodPlanNo: z.string(),
  procTypeSeq: z.number().nullable(),
  procTypeName: z.string(),
  procSeq: z.number().nullable(),
  procName: z.string(),
  workingDate: z.string(),
  workingHourFr: z.string(),
  workingHourTo: z.string(),
  totalWorkingHour: z.string(),
  empName: z.string(),
  workStatus: z.number(),
});

const workTimesResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(workTimeRowSchema).nullable(),
});

const apiUrl = () => process.env.NEXT_PUBLIC_API_URL || "";

async function fetchJson(path: string): Promise<unknown> {
  const response = await fetch(`${apiUrl()}${path}`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
}

async function fetchGrid(path: string): Promise<AtGridRow[]> {
  const parsed = gridResponseSchema.parse(await fetchJson(path));
  if (!parsed.success) {
    throw new Error("API returned success=false");
  }
  return parsed.data ?? [];
}

export const fetchAtTodayGrid = (): Promise<AtGridRow[]> =>
  fetchGrid(`/api/at/assembly/today-grid?factUnit=${FACT_UNIT}`);

export const fetchAtLiveStatus = (): Promise<AtGridRow[]> =>
  fetchGrid(`/api/at/assembly/live-status?factUnit=${FACT_UNIT}`);

export const fetchAtProcStatus = async (): Promise<AtProcStatus | null> => {
  const parsed = procStatusResponseSchema.parse(
    await fetchJson(`/api/at/assembly/proc-status?factUnit=${FACT_UNIT}`),
  );
  if (!parsed.success) {
    throw new Error("API returned success=false");
  }
  return parsed.data;
};

/** 금일 작업자 세션 시각 (금일 뷰 '시작 ~ 종료' 표기 원천) */
export const fetchAtWorkTimes = async (): Promise<AtWorkTimeRow[]> => {
  const parsed = workTimesResponseSchema.parse(
    await fetchJson(`/api/at/assembly/work-times?factUnit=${FACT_UNIT}`),
  );
  if (!parsed.success) {
    throw new Error("API returned success=false");
  }
  return parsed.data ?? [];
};
