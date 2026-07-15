// app/(protected)/monit/at/_lib/atApi.ts

import { z } from "zod";
import { FACT_UNIT } from "./constants";
import type {
  AtFossilPlan,
  AtGridRow,
  AtProcStatus,
  AtWorkTimeRow,
} from "./types";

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

/** 납기 지연 리스크 (규칙 v1, 2026-07-13) — 구백엔드 호환 위해 optional */
const deliveryRiskSchema = z.object({
  level: z.enum(["risk", "warn", "ok"]).nullable(),
  elapsedDays: z.number(),
  doneSteps: z.number(),
  totalSteps: z.number(),
  // v2 (구백엔드 호환 위해 optional)
  lotQty: z.number().optional(),
  stdExpectedDays: z.number().nullable().optional(),
  stdRatio: z.number().nullable().optional(),
  priorityScore: z.number().optional(),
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
  deliveryRisk: deliveryRiskSchema.optional(),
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

/** 이월 처리 요약 (60일 무활동 fossil 컷) — 구백엔드 호환 위해 optional */
const carryoverSummarySchema = z.object({
  freshWindowDays: z.number(),
  idleCutoffDays: z.number(),
  cutoffYmd: z.string(),
  carryoverLivePlanCount: z.number(),
  fossilPlanCount: z.number(),
  fossilRowCount: z.number(),
});

const deliverySummarySchema = z.object({
  baselineDays: z.object({
    median: z.number(),
    p80: z.number(),
    p90: z.number(),
    sampleN: z.number(),
  }),
  thresholdDays: z.number(),
  riskCounts: z.object({
    risk: z.number(),
    warn: z.number(),
    ok: z.number(),
    excluded: z.number(),
  }),
});

const procStatusSchema = z.object({
  generatedAt: z.string(),
  windowStart: z.string(),
  windowEnd: z.string(),
  locations: z.array(locationSchema),
  plans: z.array(planRowSchema),
  procs: z.array(procRowSchema),
  carryover: carryoverSummarySchema.optional(),
  delivery: deliverySummarySchema.optional(),
});

const fossilPlanSchema = z.object({
  prodPlanSeq: z.number(),
  prodPlanNo: z.string(),
  planDate: z.string().nullable(),
  modelName: z.string(),
  serialNo: z.string(),
  plannedQty: z.number(),
  workStatusName: z.string(),
  lastActivityDate: z.string().nullable(),
  idleDays: z.number(),
  procLocSeqs: z.array(z.number()),
});

const fossilResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(fossilPlanSchema).nullable(),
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

/** 이월 fossil 플랜 목록 (60일 무활동 컷 제외분 — 대기 뷰 토글 목록) */
export const fetchAtCarryoverFossil = async (): Promise<AtFossilPlan[]> => {
  const parsed = fossilResponseSchema.parse(
    await fetchJson(`/api/at/assembly/carryover-fossil?factUnit=${FACT_UNIT}`),
  );
  if (!parsed.success) {
    throw new Error("API returned success=false");
  }
  return parsed.data ?? [];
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
