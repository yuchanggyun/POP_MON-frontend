// app/(protected)/pop/unit-progress/_lib/api.ts
// 호기별 작업 진도 API (조회 3종). 스펙 §4 와이어 계약.
import { z } from "zod";
import { apiUrl } from "../../_shared/procFlowApi";

const num = z.number();
const numN = z.number().nullable();
const strN = z.string().nullable();

const statusSchema = z.enum(["error", "done", "working", "idle"]);

const unitItemSchema = z
  .object({
    qno: num,
    prodPlanSeq: num,
    prodPlanNo: z.string(),
    modelSeq: num,
    modelName: z.string(),
    serialNo: z.string(),
    planSrtDate: z.string(),
    planEndDate: z.string(),
    recentWorkingDate: z.string(),
    doneProcs: num,
    totalProcs: num,
    progressPct: num,
    // 납기 지연 예측 (2026-07-21 스펙, additive — 구백엔드 호환 optional)
    shipDate: strN.optional(),
    remainDays: numN.optional(),
    remainStdDays: num.optional(),
    risk: z.enum(["높음", "보통", "위험", "판정불가"]).optional(),
  })
  .loose();
export type UnitItem = z.infer<typeof unitItemSchema>;

const procCardSchema = z
  .object({
    procTypeSeq: num,
    procTypeName: z.string(),
    procName: z.string(),
    status: statusSchema,
    inputAt: strN,
    outputAt: strN,
    stdMin: numN,
    workMin: num,
    achievementPct: numN,
  })
  .loose();
export type ProcCard = z.infer<typeof procCardSchema>;

const locationSchema = z
  .object({
    procLocSeq: num,
    procLocName: z.string(),
    status: statusSchema,
    done: num,
    total: num,
    procs: z.array(procCardSchema),
  })
  .loose();
export type LocationGroup = z.infer<typeof locationSchema>;

const workDetailSchema = z
  .object({
    workSeq: num,
    modelName: z.string(),
    serialNo: z.string(),
    procTypeName: z.string(),
    procName: z.string(),
    inputAt: strN,
    outputAt: strN,
    workMin: num,
    workerCnt: num,
    status: statusSchema,
  })
  .loose();
export type WorkDetail = z.infer<typeof workDetailSchema>;

const detailSchema = z
  .object({
    summary: z
      .object({
        modelName: z.string(),
        serialNo: z.string(),
        prodPlanNo: z.string(),
        factUnit: num,
        doneProcs: num,
        totalProcs: num,
        progressPct: num,
        shipDate: strN,
        remainDays: numN,
        remainStdDays: num,
        risk: z.enum(["높음", "보통", "위험", "판정불가"]),
        stdTotalMin: numN,
        workTotalMin: num,
      })
      .loose(),
    locations: z.array(locationSchema),
    workDetails: z.array(workDetailSchema),
  })
  .loose();
export type UnitDetail = z.infer<typeof detailSchema>;

const filtersSchema = z.object({
  factUnits: z.array(z.object({ factUnit: num, factUnitName: z.string() })),
  models: z.array(z.object({ modelSeq: num, modelName: z.string() })),
});
export type Filters = z.infer<typeof filtersSchema>;

async function getData<T>(
  path: string,
  schema: z.ZodType<T>,
  apiBase: string | null,
): Promise<T | null> {
  const response = await fetch(`${apiUrl(apiBase)}${path}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body: unknown = await response.json().catch(() => null);
  if (body === null) throw new Error("응답 본문이 올바른 JSON이 아닙니다.");
  const parsed = z
    .object({ success: z.boolean(), data: schema.nullable() })
    .parse(body);
  return parsed.data;
}

export const fetchFilters = async (
  factUnit: number,
  apiBase: string | null,
): Promise<Filters> =>
  (await getData(
    `/api/pop/unit-progress/filters?factUnit=${factUnit}`,
    filtersSchema,
    apiBase,
  )) ?? { factUnits: [], models: [] };

export const fetchUnits = async (
  params: {
    factUnit: number;
    monthFrom: string;
    monthTo: string;
    modelSeq?: number;
    serialNo?: string;
  },
  apiBase: string | null,
): Promise<UnitItem[]> => {
  const qs = new URLSearchParams({ factUnit: String(params.factUnit) });
  if (params.monthFrom) qs.set("monthFrom", params.monthFrom);
  if (params.monthTo) qs.set("monthTo", params.monthTo);
  if (params.modelSeq) qs.set("modelSeq", String(params.modelSeq));
  if (params.serialNo) qs.set("serialNo", params.serialNo);
  const data = await getData(
    `/api/pop/unit-progress/units?${qs.toString()}`,
    z.object({ total: num, units: z.array(unitItemSchema) }),
    apiBase,
  );
  return data?.units ?? [];
};

export const fetchDetail = async (
  prodPlanSeq: number,
  apiBase: string | null,
): Promise<UnitDetail | null> =>
  getData(`/api/pop/unit-progress/units/${prodPlanSeq}`, detailSchema, apiBase);
