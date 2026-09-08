// app/(protected)/monit/_shared/_hooks/useUnitDetail.ts
"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import type { ProcData } from "../_lib/types";

/** CP 조립 라인. FE=3, AT=4 는 호출부가 factUnit 으로 넘긴다. */
const DEFAULT_FACT_UNIT = 2 as const;

const unitListItemSchema = z.object({
  prodPlanSeq: z.number(),
  prodPlanNo: z.string(),
  modelSeq: z.number(),
  modelName: z.string(),
  serialNo: z.string(),
  recentWorkingDate: z.string().nullish(),
});

const unitListEnvelopeSchema = z.object({
  success: z.boolean(),
  data: z.array(unitListItemSchema).optional(),
});

const unitResolveSchema = z.object({
  prodPlanSeq: z.number(),
  prodPlanNo: z.string(),
  modelSeq: z.number(),
  modelName: z.string(),
  serialNo: z.string(),
  factUnit: z.number(),
});

const unitResolveEnvelopeSchema = z.object({
  success: z.boolean(),
  data: unitResolveSchema.nullish(),
});

const unitStepSchema = z.object({
  name: z.string(),
  status: z.enum(["NOT_STARTED", "IN_PROGRESS", "COMPLETED"]),
  completedAt: z.string().nullable(),
  durationMinutes: z.number().nullable(),
  durationText: z.string().nullish(),
});

const unitDetailEnvelopeSchema = z.object({
  success: z.boolean(),
  data: z
    .object({
      prodPlanNo: z.string(),
      modelName: z.string(),
      serialNo: z.string(),
      steps: z.array(unitStepSchema),
    })
    .optional(),
});

export type UnitListItem = z.infer<typeof unitListItemSchema>;
export type UnitStep = z.infer<typeof unitStepSchema>;
export type UnitDetail = z.infer<typeof unitDetailEnvelopeSchema>["data"];

/** 상세조회에 필요한 최소 키. 카드가 이미 알고 있으면 목록/역해석을 건너뛴다. */
export type UnitKey = {
  prodPlanSeq: number;
  modelSeq: number;
  serialNo: string;
};

/** 모달이 필요로 하는 카드 최소 형태 (CP ProcData 와 호환) */
export type UnitDetailCell = Pick<
  ProcData,
  | "model"
  | "serialNo"
  | "processName"
  | "startTime"
  | "workerCount"
  | "inputHours"
  | "workers"
> &
  Partial<Pick<ProcData, "status">>;

const apiUrl = () => process.env.NEXT_PUBLIC_API_URL || "";

const fetchUnits = async (factUnit: number): Promise<UnitListItem[]> => {
  const params = new URLSearchParams({ factUnit: String(factUnit) });
  const response = await fetch(
    `${apiUrl()}/api/cp/assembly/monitoring/units?${params.toString()}`,
    { cache: "no-store" },
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload = unitListEnvelopeSchema.parse(await response.json());
  return payload.success ? payload.data ?? [] : [];
};

/**
 * 목록으로 해석되지 않는 카드를 위한 역해석.
 * `units` 목록 SP 는 "미입고·미출고 진행중 호기"만 돌려주므로, 이미 입고·출고된
 * 계획의 카드는 목록에 없다 (FE 실측 2026-09-08: 19장 중 3장).
 */
const fetchUnitKey = async (
  factUnit: number,
  modelName: string,
  serialNo: string,
): Promise<UnitKey | null> => {
  const params = new URLSearchParams({
    factUnit: String(factUnit),
    modelName,
    serialNo,
  });
  const response = await fetch(
    `${apiUrl()}/api/cp/assembly/monitoring/units/resolve?${params.toString()}`,
    { cache: "no-store" },
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload = unitResolveEnvelopeSchema.parse(await response.json());
  if (!payload.success || !payload.data) return null;
  const { prodPlanSeq, modelSeq, serialNo: resolved } = payload.data;
  return { prodPlanSeq, modelSeq, serialNo: resolved };
};

const fetchUnitDetail = async (
  factUnit: number,
  key: UnitKey,
): Promise<UnitDetail> => {
  const params = new URLSearchParams({
    factUnit: String(factUnit),
    modelSeq: String(key.modelSeq),
    prodPlanSeq: String(key.prodPlanSeq),
    serialNo: key.serialNo,
  });
  const response = await fetch(
    `${apiUrl()}/api/cp/assembly/monitoring/units/detail?${params.toString()}`,
    { cache: "no-store" },
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload = unitDetailEnvelopeSchema.parse(await response.json());
  return payload.success ? payload.data : undefined;
};

// 매칭 키는 모델명+시리얼 조합 (시리얼 단독은 모델 간 중복 실측됨), 다중 매칭 시 최근 작업일 우선
const matchUnit = (
  units: UnitListItem[],
  cell: UnitDetailCell,
): UnitListItem | undefined => {
  const candidates = units.filter(
    (unit) => unit.modelName === cell.model && unit.serialNo === cell.serialNo,
  );
  if (candidates.length === 0) return undefined;
  return [...candidates].sort((a, b) =>
    (b.recentWorkingDate ?? "").localeCompare(a.recentWorkingDate ?? ""),
  )[0];
};

export type UseUnitDetailOptions = {
  /** CP=2(기본) / FE=3 / AT=4 */
  factUnit?: number;
  /**
   * 카드가 이미 아는 키. 주어지면 목록·역해석을 건너뛴다.
   * AT 라인은 카드 첫 줄이 `모델 / 품번 / 품명` 이라 호기가 없어(실측: 전 호기 '0000',
   * EH22 중복) 모델+시리얼 매칭이 원리적으로 불가하다. proc-status 가 들고 있는
   * prodPlanSeq·modelSeq 를 그대로 넘긴다.
   */
  unitKey?: UnitKey | null;
};

/**
 * 카드 → 공정 이력 해석. 3단으로 시도한다.
 *   ① 호출부가 넘긴 unitKey        (AT)
 *   ② `units` 목록의 모델+시리얼 매칭 (CP 실측 미매칭 0건 — 기존 경로 보존)
 *   ③ `units/resolve` 역해석 폴백    (FE 목록 누락분)
 */
export function useUnitDetail(
  cell: UnitDetailCell | null,
  options: UseUnitDetailOptions = {},
) {
  const factUnit = options.factUnit ?? DEFAULT_FACT_UNIT;
  const explicitKey = options.unitKey ?? null;
  const needsLookup = !!cell && !explicitKey;

  const unitsQuery = useQuery({
    queryKey: ["cp-units", factUnit],
    queryFn: () => fetchUnits(factUnit),
    enabled: needsLookup,
    staleTime: 60_000,
    retry: 1,
  });

  const matchedUnit =
    needsLookup && cell && unitsQuery.data
      ? matchUnit(unitsQuery.data, cell)
      : undefined;

  // 목록에 없을 때만 역해석 — 기존 CP 경로에는 영향이 없다
  const resolveEnabled =
    needsLookup && unitsQuery.isSuccess && !matchedUnit && !!cell?.model;

  const resolveQuery = useQuery({
    queryKey: ["cp-unit-resolve", factUnit, cell?.model, cell?.serialNo],
    queryFn: () => fetchUnitKey(factUnit, cell!.model, cell!.serialNo),
    enabled: resolveEnabled,
    staleTime: 60_000,
    retry: 1,
  });

  const resolvedKey: UnitKey | null =
    explicitKey ??
    (matchedUnit
      ? {
          prodPlanSeq: matchedUnit.prodPlanSeq,
          modelSeq: matchedUnit.modelSeq,
          serialNo: matchedUnit.serialNo,
        }
      : resolveQuery.data ?? null);

  const detailQuery = useQuery({
    queryKey: [
      "cp-unit-detail",
      factUnit,
      resolvedKey?.modelSeq,
      resolvedKey?.prodPlanSeq,
      resolvedKey?.serialNo,
    ],
    queryFn: () => fetchUnitDetail(factUnit, resolvedKey as UnitKey),
    enabled: !!cell && !!resolvedKey,
    staleTime: 30_000,
    retry: 1,
  });

  const isLoading =
    (needsLookup && unitsQuery.isLoading) ||
    (resolveEnabled && resolveQuery.isLoading) ||
    (!!resolvedKey && detailQuery.isLoading);

  const isError =
    unitsQuery.isError || resolveQuery.isError || detailQuery.isError;

  // 키를 끝내 못 찾은 상태 = 로딩이 끝났고 오류도 아닌데 키가 없다.
  // (로딩 중에 notFound 가 참이 되면 모달이 '찾을 수 없습니다'를 깜빡인다)
  const notFound = !!cell && !resolvedKey && !isLoading && !isError;

  return {
    unitKey: resolvedKey,
    detail: detailQuery.data,
    steps: detailQuery.data?.steps ?? [],
    isLoading,
    isError,
    notFound,
  };
}
