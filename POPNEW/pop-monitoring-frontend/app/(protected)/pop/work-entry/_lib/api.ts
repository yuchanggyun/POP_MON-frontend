// app/(protected)/pop/work-entry/_lib/api.ts
// 백엔드 /api/at/pop-work-entry/* 호출 + zod 경계 검증

import { z } from "zod";
import type {
  ZoneRow,
  WorkerPairRow,
  PlanRow,
  ProcRow,
  ProcWorkerRow,
} from "./types";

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

export const fetchZones = (
  factUnit: number,
  apiBase: string | null,
): Promise<ZoneRow[]> =>
  getJson(`/api/at/pop-work-entry/zones?factUnit=${factUnit}`, zoneSchema, apiBase);

export const fetchWorkers = (
  factUnit: number,
  apiBase: string | null,
): Promise<WorkerPairRow[]> =>
  getJson(
    `/api/at/pop-work-entry/workers?factUnit=${factUnit}`,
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
