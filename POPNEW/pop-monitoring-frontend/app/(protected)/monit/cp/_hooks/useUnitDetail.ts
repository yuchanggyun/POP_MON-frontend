// app/(protected)/monit/cp/_hooks/useUnitDetail.ts
"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import type { ProcData } from "../_lib/types";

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

const apiUrl = () => process.env.NEXT_PUBLIC_API_URL || "";

const fetchUnits = async (): Promise<UnitListItem[]> => {
  const params = new URLSearchParams({ factUnit: String(DEFAULT_FACT_UNIT) });
  const response = await fetch(
    `${apiUrl()}/api/cp/assembly/monitoring/units?${params.toString()}`,
    { cache: "no-store" },
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload = unitListEnvelopeSchema.parse(await response.json());
  return payload.success ? payload.data ?? [] : [];
};

const fetchUnitDetail = async (unit: UnitListItem): Promise<UnitDetail> => {
  const params = new URLSearchParams({
    factUnit: String(DEFAULT_FACT_UNIT),
    modelSeq: String(unit.modelSeq),
    prodPlanSeq: String(unit.prodPlanSeq),
    serialNo: unit.serialNo,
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
  cell: ProcData,
): UnitListItem | undefined => {
  const candidates = units.filter(
    (unit) => unit.modelName === cell.model && unit.serialNo === cell.serialNo,
  );
  if (candidates.length === 0) return undefined;
  return [...candidates].sort((a, b) =>
    (b.recentWorkingDate ?? "").localeCompare(a.recentWorkingDate ?? ""),
  )[0];
};

export function useUnitDetail(cell: ProcData | null) {
  const unitsQuery = useQuery({
    queryKey: ["cp-units", DEFAULT_FACT_UNIT],
    queryFn: fetchUnits,
    enabled: !!cell,
    staleTime: 60_000,
    retry: 1,
  });

  const matchedUnit =
    cell && unitsQuery.data ? matchUnit(unitsQuery.data, cell) : undefined;

  const detailQuery = useQuery({
    queryKey: [
      "cp-unit-detail",
      DEFAULT_FACT_UNIT,
      matchedUnit?.modelSeq,
      matchedUnit?.prodPlanSeq,
      matchedUnit?.serialNo,
    ],
    queryFn: () => fetchUnitDetail(matchedUnit as UnitListItem),
    enabled: !!matchedUnit,
    staleTime: 30_000,
    retry: 1,
  });

  const isLoading =
    unitsQuery.isLoading || (!!matchedUnit && detailQuery.isLoading);
  const notFound =
    !!cell && unitsQuery.isSuccess && !matchedUnit;
  const isError = unitsQuery.isError || detailQuery.isError;

  return {
    unit: matchedUnit,
    detail: detailQuery.data,
    steps: detailQuery.data?.steps ?? [],
    isLoading,
    isError,
    notFound,
  };
}
