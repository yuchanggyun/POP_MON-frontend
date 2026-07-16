// app/(protected)/pop/_shared/procFlowApi.ts
// 공정흐름별 완료확인(PgmSeq 2003812) 공용 API — work-entry 모달과 독립 페이지가 공유.
// 스펙: docs/superpowers/specs/2026-07-07-pop-proc-flow-status-web-design.md

import { z } from "zod";

const num = z.number();
const numN = z.number().nullable();
const strN = z.string().nullable();

export function apiUrl(apiBaseOverride: string | null): string {
  // ?apiBase= 진단용 오버라이드 (jegwan 관용구)
  return apiBaseOverride || process.env.NEXT_PUBLIC_API_URL || "";
}

async function getData<T>(
  path: string,
  schema: z.ZodType<T>,
  apiBase: string | null,
): Promise<T | null> {
  const response = await fetch(`${apiUrl(apiBase)}${path}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body: unknown = await response.json();
  const parsed = z
    .object({ success: z.boolean(), data: schema.nullable() })
    .parse(body);
  return parsed.data;
}

/* ---------- 생산사업장 콤보 (기존 /fact-units 재사용) ---------- */

const factUnitSchema = z.object({ FactUnit: num, FactUnitName: z.string() });
export type FactUnitRow = z.infer<typeof factUnitSchema>;

export const fetchFactUnits = async (
  apiBase: string | null,
): Promise<FactUnitRow[]> =>
  (await getData(
    `/api/at/pop-work-entry/fact-units`,
    z.array(factUnitSchema),
    apiBase,
  )) ?? [];

/* ---------- 크로스탭 3결과셋 (evdm_TPDPOPDailyWorkProcTypeWorkEndQuery) ---------- */

const procTypeStatusSchema = z.object({
  columns: z.array(z.object({ ColIDX: num, Title: strN }).loose()),
  rows: z.array(
    z
      .object({
        RowIDX: num,
        ModelSeq: numN.optional(),
        SerialNo: strN,
        ModelName: strN,
        ProdPlanNo: strN,
        TotWorkTime: strN,
      })
      .loose(),
  ),
  cells: z.array(
    z.object({ RowIDX: num, ColIDX: num, StatusValue: strN }).loose(),
  ),
});
export type ProcTypeStatus = z.infer<typeof procTypeStatusSchema>;

export const fetchProcTypeStatus = async (
  params: {
    factUnit: number;
    modelSeq?: number;
    serialNo?: string;
    specSeq?: number;
    /** 조회 시작월 YYYYMM. 빈값이면 최근 1년 윈도우 */
    fromYm?: string;
    /** 조회 종료월 YYYYMM (해당 월 말일 포함). 빈값이면 최근 1년 윈도우 */
    toYm?: string;
  },
  apiBase: string | null,
): Promise<ProcTypeStatus> => {
  const qs = new URLSearchParams({ factUnit: String(params.factUnit) });
  if (params.modelSeq) qs.set("modelSeq", String(params.modelSeq));
  if (params.serialNo) qs.set("serialNo", params.serialNo);
  if (params.specSeq) qs.set("specSeq", String(params.specSeq));
  if (params.fromYm) qs.set("fromYm", params.fromYm);
  if (params.toYm) qs.set("toYm", params.toYm);
  return (
    (await getData(
      `/api/at/pop-work-entry/proc-type-status?${qs.toString()}`,
      procTypeStatusSchema,
      apiBase,
    )) ?? { columns: [], rows: [], cells: [] }
  );
};

/* ---------- 사양구조/기종 검색형 드롭다운 목록 ---------- */

const lookupItemSchema = z.object({ seq: num, name: z.string() });
export type LookupItem = z.infer<typeof lookupItemSchema>;

const procFlowLookupsSchema = z.object({
  specs: z.array(lookupItemSchema),
  models: z.array(lookupItemSchema),
});
export type ProcFlowLookups = z.infer<typeof procFlowLookupsSchema>;

export const fetchProcFlowLookups = async (
  params: { factUnit: number; specSeq?: number },
  apiBase: string | null,
): Promise<ProcFlowLookups> => {
  const qs = new URLSearchParams({ factUnit: String(params.factUnit) });
  if (params.specSeq) qs.set("specSeq", String(params.specSeq));
  return (
    (await getData(
      `/api/at/pop-work-entry/proc-flow-lookups?${qs.toString()}`,
      procFlowLookupsSchema,
      apiBase,
    )) ?? { specs: [], models: [] }
  );
};
