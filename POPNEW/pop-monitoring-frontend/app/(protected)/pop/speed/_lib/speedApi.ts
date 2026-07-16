// app/(protected)/pop/speed/_lib/speedApi.ts
// 생산속도 분석 API — GET /api/pop/speed/* (조회 전용, zod 경계 검증)
//
// 2026-07-16 구조 교정: 공정흐름(ProcTypeSeq) 단일축 → 흐름 → 세부공정(ProcSeq) 2계층.
// 구 /cycle-times·/process-detail은 산식(다일 WorkSeq를 하루 span으로 계산)과
// 조인(ProdPlanSeq 단독 → 26.7배 팬아웃)이 구조적으로 깨져 있어 제거됐다.
// 근거: docs/superpowers/specs/2026-07-16-pop-speed-structure-probe.md

import { z } from "zod";

const num = z.number();
const numOrNull = z.number().nullable();

export function apiUrl(apiBaseOverride: string | null): string {
  // ?apiBase= 진단용 오버라이드 (jegwan 관용구)
  return apiBaseOverride || process.env.NEXT_PUBLIC_API_URL || "";
}

async function getData<T>(
  path: string,
  schema: z.ZodType<T>,
  apiBase: string | null,
): Promise<T> {
  const response = await fetch(`${apiUrl(apiBase)}${path}`, {
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body: unknown = await response.json();
  const parsed = z.object({ success: z.boolean(), data: schema }).parse(body);
  return parsed.data;
}

/* ---- 공정흐름 랭킹 ---- */
const flowSpeedSchema = z.object({
  procTypeSeq: num,
  procTypeName: z.string(),
  /** 흐름 하위 세부공정 수 */
  stepCount: num,
  /** 실작업 평균(h) — 표본 없으면 null (0으로 위장하지 않는다) */
  avgWorkHours: numOrNull,
  workSampleN: num,
  /** 리드타임 평균(일) — 창내 종료행 기준 */
  avgLeadDays: numOrNull,
  maxLeadDays: numOrNull,
  completedCount: num,
  inProgressCount: num,
  /** 대기·중단 (화석 제외) */
  waitingCount: num,
  /** 60일 무활동 미종결 */
  fossilCount: num,
  maxStayDays: numOrNull,
});
export type FlowSpeedRow = z.infer<typeof flowSpeedSchema>;

/* ---- 세부공정 흐름도 단계 ---- */
const flowStepSchema = z.object({
  /** 흐름도 순서 (ProcTypeItem.ProcNo). 9999 = 계획에 없는 실적 */
  procNo: num,
  procSeq: num,
  procName: z.string(),
  avgWorkHours: numOrNull,
  workSampleN: num,
  avgLeadDays: numOrNull,
  completedCount: num,
  inProgressCount: num,
  waitingCount: num,
  fossilCount: num,
  maxStayDays: numOrNull,
});
export type FlowStepRow = z.infer<typeof flowStepSchema>;

/* ---- 세부공정 미종결 호기 ---- */
const stepUnitSchema = z.object({
  serialNo: z.string(),
  model: z.string(),
  status: z.enum(["inProgress", "waiting"]),
  workingStDate: z.string(),
  stayDays: num,
  /** 마지막 활동 이후 경과일 */
  idleDays: num,
  isFossil: z.boolean(),
});
export type StepUnitRow = z.infer<typeof stepUnitSchema>;

export const fetchFlowSpeeds = (
  params: { factUnit: number; days: number },
  apiBase: string | null,
): Promise<FlowSpeedRow[]> =>
  getData(
    `/api/pop/speed/flows?factUnit=${params.factUnit}&days=${params.days}`,
    z.array(flowSpeedSchema),
    apiBase,
  );

export const fetchFlowSteps = (
  params: { factUnit: number; days: number; procTypeSeq: number },
  apiBase: string | null,
): Promise<FlowStepRow[]> =>
  getData(
    `/api/pop/speed/flow-steps?factUnit=${params.factUnit}&days=${params.days}&procTypeSeq=${params.procTypeSeq}`,
    z.array(flowStepSchema),
    apiBase,
  );

export const fetchStepUnits = (
  params: { factUnit: number; procTypeSeq: number; procSeq: number },
  apiBase: string | null,
): Promise<StepUnitRow[]> =>
  getData(
    `/api/pop/speed/step-units?factUnit=${params.factUnit}&procTypeSeq=${params.procTypeSeq}&procSeq=${params.procSeq}`,
    z.array(stepUnitSchema),
    apiBase,
  );
