// app/(protected)/pop/work-entry/_lib/api.ts
// 백엔드 /api/at/pop-work-entry/* 호출 + zod 경계 검증

import { z } from "zod";
import { postRaw } from "../../_meta-crud/api";
import type {
  ZoneRow,
  WorkerPairRow,
  PlanRow,
  ProcRow,
  ProcWorkerRow,
} from "./types";
import type { LineKey } from "./lineProfiles";

// 공정흐름별 완료확인 공용화로 이동 — 기존 import 경로 호환 재수출
export {
  fetchFactUnits,
  fetchProcTypeStatus,
  type FactUnitRow,
  type ProcTypeStatus,
} from "../../_shared/procFlowApi";

const num = z.number();
const numN = z.number().nullable();
const strN = z.string().nullable();

const zoneSchema = z.object({
  FactUnit: num,
  FactUnitName: z.string(),
  ShopCode: num,
  Shop: z.string(),
  ProcLocSeq: num,
  ProcLocName: z.string(),
});

const workerPairSchema = z.object({
  LeftDeptSeq: numN,
  LeftEmpSeq: numN,
  LeftEmpName: strN,
  RightDeptSeq: numN.optional().nullable(),
  RightEmpSeq: numN.optional().nullable(),
  RightEmpName: strN.optional().nullable(),
});

const planSchema = z.object({
  FactUnit: num,
  ProdPlanSeq: num,
  ProdPlanNo: z.string(),
  ModelSeq: num,
  ModelName: strN,
  SerialNo: strN,
  PoPProcSeq: num,
  ProcLocSeq: num,
  ProcTypeSeq: num,
  TemplateSeq: numN.optional(),
  ItemSeq: numN.optional(),
  ItemNo: strN.optional(),
  ItemName: strN.optional(),
  PlannedQty: numN,
  ActualQty: numN,
  WorkStatusName: strN,
  CompleteDate: strN.optional(),
  CompleteYN: z.union([z.string(), z.number()]).nullable().optional(),
  // 결함2 — line 지정 여부와 무관하게 항상 존재(../_lib/planStatus.ts resolvePlanStatus).
  // optional인 이유는 SP가 계획 0건을 반환하면 백엔드가 이 집계 자체를 생략하기 때문.
  HasProcError: z.union([z.literal(0), z.literal(1)]).optional(),
});

const procSchema = z.object({
  FactUnit: num,
  ProdPlanSeq: num,
  ProdPlanNo: z.string(),
  ModelSeq: num,
  ModelName: strN,
  SerialNo: strN,
  PoPProcSeq: num,
  ProcTypeProcNo: z.union([z.string(), z.number()]).nullable(),
  ProcTypeSeq: num,
  ProcTypeName: strN,
  ProcSeq: num,
  ProcLocSeq: num,
  ProcName: strN,
  WorkSeq: numN,
  WorkStatus: numN,
  WorkStatusName: strN,
  ProcErrorYN: strN,
  WorkingSTDate: strN,
  WorkingENDDate: strN,
  StartDate: strN,
  TotalWorkingHour: strN,
  PlannedQty: numN,
  ActualQty: numN,
  CompletedQty: numN,
});

const procWorkerSchema = z.object({
  WorkSeq: num,
  WorkSerl: num,
  DeptSeq: numN,
  EmpSeq: num,
  EmpSerl: num,
  EmpName: strN,
  WorkingDate: strN,
  WorkingHourFr: strN,
  WorkingHourTo: strN,
  ProcErrorState: strN,
  ProcErrorYN: z.union([z.string(), z.number()]).nullable(),
  ActualQty: numN,
});

function apiUrl(apiBaseOverride: string | null): string {
  // ?apiBase= 진단용 오버라이드 (jegwan 관용구)
  return apiBaseOverride || process.env.NEXT_PUBLIC_API_URL || "";
}

async function getJson<T>(
  path: string,
  schema: z.ZodType<T>,
  apiBase: string | null,
): Promise<T[]> {
  const response = await fetch(`${apiUrl(apiBase)}${path}`, {
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body: unknown = await response.json();
  const parsed = z
    .object({ success: z.boolean(), data: z.array(schema).nullable() })
    .parse(body);
  return parsed.data ?? [];
}

// line: 라인 전용 페이지 키 — 지정 시 서버가 factUnit·부서·구역 출처를 확정한다(스펙 §3.2)
export const fetchZones = (
  factUnit: number,
  apiBase: string | null,
  line?: LineKey,
): Promise<ZoneRow[]> =>
  getJson(
    `/api/at/pop-work-entry/zones?factUnit=${factUnit}${line ? `&line=${line}` : ""}`,
    zoneSchema,
    apiBase,
  );

export const fetchWorkers = (
  factUnit: number,
  apiBase: string | null,
  line?: LineKey,
): Promise<WorkerPairRow[]> =>
  getJson(
    `/api/at/pop-work-entry/workers?factUnit=${factUnit}${line ? `&line=${line}` : ""}`,
    workerPairSchema,
    apiBase,
  ) as Promise<WorkerPairRow[]>;

export const fetchPlans = (
  params: {
    factUnit: number;
    procLocSeq: number;
    startDate: string;
    endDate: string;
    prodPlanNo?: string;
    // 결함2 — 백엔드는 이 값의 지정 여부와 무관하게 계획별 HasProcError를 항상 덧붙인다
    // (2026-09-06부터 통합/발주 페이지도 라인 페이지와 동일하게 받는다). line은 factUnit/
    // 부서/구역 출처를 서버 상수로 고정하는 라인 전용 페이지 식별 용도로만 쓰인다.
    line?: LineKey;
  },
  apiBase: string | null,
): Promise<PlanRow[]> => {
  const qs = new URLSearchParams({
    factUnit: String(params.factUnit),
    procLocSeq: String(params.procLocSeq),
    startDate: params.startDate,
    endDate: params.endDate,
  });
  if (params.prodPlanNo) qs.set("prodPlanNo", params.prodPlanNo);
  if (params.line) qs.set("line", params.line);
  return getJson(
    `/api/at/pop-work-entry/plans?${qs.toString()}`,
    planSchema,
    apiBase,
  );
};

export const fetchProcs = (
  params: { factUnit: number; procLocSeq: number; prodPlanSeq: number },
  apiBase: string | null,
): Promise<ProcRow[]> => {
  const qs = new URLSearchParams({
    factUnit: String(params.factUnit),
    procLocSeq: String(params.procLocSeq),
    prodPlanSeq: String(params.prodPlanSeq),
  });
  return getJson(
    `/api/at/pop-work-entry/procs?${qs.toString()}`,
    procSchema,
    apiBase,
  );
};

/* ---------- 팝업 조회 API ---------- */

const pbomRowSchema = z.object({
  Color: num,
  SpecDetailNameK: strN,
  TopItemNo: strN.optional(),
  AssyItemNo: strN,
  ItemNo: strN,
  ItemName: strN,
  Qty: numN,
  BomQty: numN,
  OrderQty: numN,
  Spec: strN,
  Material: strN,
});
export type PbomRow = z.infer<typeof pbomRowSchema>;

export const fetchPbom = (
  params: { prodPlanSeq: number; procTypeSeq: number },
  apiBase: string | null,
): Promise<PbomRow[]> =>
  getJson(
    `/api/at/pop-work-entry/pbom?prodPlanSeq=${params.prodPlanSeq}&procTypeSeq=${params.procTypeSeq}`,
    pbomRowSchema,
    apiBase,
  );

/* ---------- 팝업 자유 행 조회 (백엔드가 SP 원시 컬럼 반환) ---------- */

const rawRowSchema = z.record(z.string(), z.unknown());
export type RawRow = Record<string, unknown>;

async function getRawRows(path: string, apiBase: string | null): Promise<RawRow[]> {
  return getJson(path, rawRowSchema, apiBase);
}

export const fetchProcErrorHistory = (
  k: { workSeq: number; workSerl: number; empSeq: number; empSerl: number },
  apiBase: string | null,
) =>
  getRawRows(
    `/api/at/pop-work-entry/proc-error-history?workSeq=${k.workSeq}&workSerl=${k.workSerl}&empSeq=${k.empSeq}&empSerl=${k.empSerl}`,
    apiBase,
  );

export const fetchWorkerInfo = (
  k: { workSeq: number; workSerl: number; empSeq: number; empSerl: number },
  apiBase: string | null,
) =>
  getRawRows(
    `/api/at/pop-work-entry/worker-info?workSeq=${k.workSeq}&workSerl=${k.workSerl}&empSeq=${k.empSeq}&empSerl=${k.empSerl}`,
    apiBase,
  );

export const fetchDownTimeInit = (factUnit: number, apiBase: string | null) =>
  getRawRows(`/api/at/pop-work-entry/downtime-init?factUnit=${factUnit}`, apiBase);

export const fetchMultiList = (
  params: { factUnit: number; empName?: string; runOnly?: boolean },
  apiBase: string | null,
) => {
  const qs = new URLSearchParams({ factUnit: String(params.factUnit) });
  if (params.empName) qs.set("empName", params.empName);
  if (params.runOnly) qs.set("runOnly", "1");
  return getRawRows(`/api/at/pop-work-entry/multi/list?${qs.toString()}`, apiBase);
};

export const fetchMultiProdPlans = (
  params: { factUnit: number; procLocSeq: number; startDate: string; endDate: string },
  apiBase: string | null,
) =>
  getRawRows(
    `/api/at/pop-work-entry/multi/prod-plans?factUnit=${params.factUnit}&procLocSeq=${params.procLocSeq}&startDate=${params.startDate}&endDate=${params.endDate}`,
    apiBase,
  );

export const fetchMultiProcs = (
  params: { factUnit: number; procLocSeq: number; prodPlanSeq: number },
  apiBase: string | null,
) =>
  getRawRows(
    `/api/at/pop-work-entry/multi/procs?factUnit=${params.factUnit}&procLocSeq=${params.procLocSeq}&prodPlanSeq=${params.prodPlanSeq}`,
    apiBase,
  );

/* ---------- 쓰기 API (2026-07-06 승인 — 원화면 2003220/4·5 체인) ---------- */

const writeResultRowSchema = z
  .object({
    Status: numN.optional(),
    Result: strN.optional(),
    WorkSeq: numN.optional(),
    WorkSerl: numN.optional(),
    EmpSeq: numN.optional(),
    State: strN.optional(),
  })
  .loose();

const writeResponseSchema = z.object({
  success: z.boolean(),
  data: z
    .object({ ok: z.boolean(), rows: z.array(writeResultRowSchema) })
    .nullable(),
});

export type WriteResult = { ok: boolean; rows: { Status?: number | null; Result?: string | null }[] };

// 전송은 엔진 postRaw에 위임한다 — credentials:"include"(pop_sess 쿠키)를 화면마다 흩어 두지
// 않기 위해서다. NEXT_PUBLIC_API_URL이 절대 URL이라 저장 요청은 교차 출처이고, fetch 기본값
// same-origin으로는 쿠키가 빠져 백엔드 PopSessionGuard가 401을 던진다(= 저장 즉사).
// 여기 남는 것은 이 화면 고유의 응답 파싱뿐이다.
async function postJson(
  path: string,
  body: unknown,
  apiBase: string | null,
): Promise<WriteResult> {
  const raw = await postRaw(path, body, apiBase);
  const parsed = writeResponseSchema.parse(raw);
  return parsed.data ?? { ok: false, rows: [] };
}

export interface ProcContextPayload {
  factUnit: number;
  prodPlanSeq: number;
  poPProcSeq: number;
  procTypeSeq: number;
  procSeq: number;
  procName: string;
  workSeq: number;
  actualQty?: number;
}

export const postWorkSave = (
  body: {
    action: "start" | "end";
    proc: ProcContextPayload;
    workers?: { empSeq: number; deptSeq: number; empName: string }[];
  },
  apiBase: string | null,
): Promise<WriteResult> =>
  postJson("/api/at/pop-work-entry/work-save", body, apiBase);

export const postWorkerDelete = (
  body: {
    proc: ProcContextPayload;
    workers: {
      workSeq: number;
      workSerl: number;
      empSeq: number;
      empSerl: number;
      workingDate?: string;
      workingHourFr?: string;
      workingHourTo?: string;
      actualQty?: number;
    }[];
  },
  apiBase: string | null,
): Promise<WriteResult> =>
  postJson("/api/at/pop-work-entry/worker-delete", body, apiBase);

export interface WorkerKeyPayload {
  workSeq: number;
  workSerl: number;
  empSeq: number;
  empSerl: number;
}

export const postProcError = (
  body: {
    proc: ProcContextPayload;
    workers: WorkerKeyPayload[];
    stopType: number;
    stopRemark?: string;
    remark?: string;
    withWorkStop: boolean;
  },
  apiBase: string | null,
): Promise<WriteResult> =>
  postJson("/api/at/pop-work-entry/proc-error", body, apiBase);

export const postProcErrorCancel = (
  body: { proc: ProcContextPayload; workers: WorkerKeyPayload[] },
  apiBase: string | null,
): Promise<WriteResult> =>
  postJson("/api/at/pop-work-entry/proc-error-cancel", body, apiBase);

export const postWorkerTime = (
  body: {
    proc: ProcContextPayload;
    worker: WorkerKeyPayload;
    workingHourFr: string;
    workingHourTo?: string;
    totalWorkingHour?: string;
    actualQty?: number;
    workingIssue?: string;
    remark?: string;
  },
  apiBase: string | null,
): Promise<WriteResult> =>
  postJson("/api/at/pop-work-entry/worker-time", body, apiBase);

export const postDownTime = (
  body: {
    factUnit: number;
    poPProcSeq: number;
    prodPlanSeq: number;
    procTypeSeq: number;
    procSeq: number;
    modelSeq?: number;
    workingDate: string;
    workingHourFr: string;
    workingHourTo?: string;
    totalWorkingHour?: string;
    workingIssue: string;
    remark?: string;
    workers: { empSeq: number; deptSeq: number; empName: string }[];
  },
  apiBase: string | null,
): Promise<WriteResult> =>
  postJson("/api/at/pop-work-entry/downtime", body, apiBase);

export interface MultiRowPayload {
  factUnit: number;
  multiWorkSeq?: number;
  multiWorkSerl?: number;
  workSeq?: number;
  workSerl?: number;
  empSeq: number;
  empSerl?: number;
  deptSeq?: number;
  empName?: string;
  prodPlanSeq: number;
  poPProcSeq: number;
  procTypeSeq: number;
  procSeq: number;
  procName?: string;
  actualQty?: number;
  workingDate?: string;
}

export const postMultiAction = (
  body: {
    action: "start" | "stop" | "end" | "qtyUpdate" | "delete";
    rows: MultiRowPayload[];
  },
  apiBase: string | null,
): Promise<WriteResult> =>
  postJson("/api/at/pop-work-entry/multi/action", body, apiBase);

export const fetchProcWorkers = (
  params: {
    factUnit: number;
    prodPlanSeq: number;
    procTypeSeq: number;
    procSeq: number;
  },
  apiBase: string | null,
): Promise<ProcWorkerRow[]> => {
  const qs = new URLSearchParams({
    factUnit: String(params.factUnit),
    prodPlanSeq: String(params.prodPlanSeq),
    procTypeSeq: String(params.procTypeSeq),
    procSeq: String(params.procSeq),
  });
  return getJson(
    `/api/at/pop-work-entry/proc-workers?${qs.toString()}`,
    procWorkerSchema,
    apiBase,
  );
};
