// app/(protected)/pop/work-entry/_hooks/usePopWorkEntryQueries.ts
"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  fetchFactUnits,
  fetchZones,
  fetchWorkers,
  fetchPlans,
  fetchProcs,
  fetchProcWorkers,
} from "../_lib/api";
import { PLANS_REFRESH_MS } from "../_lib/constants";
import type { LineKey } from "../_lib/lineProfiles";

/** ?apiBase= 진단용 오버라이드 + 문서 hidden 감지 (jegwan 관용구) */
export function usePopQueryEnv() {
  const [isHidden, setIsHidden] = useState(false);
  const [apiBase] = useState<string | null>(() =>
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("apiBase")
      : null,
  );

  useEffect(() => {
    const onVisibility = () => setIsHidden(document.hidden);
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  return { apiBase, isHidden };
}

export function useFactUnitsQuery(apiBase: string | null) {
  return useQuery({
    queryKey: ["popWorkEntryFactUnits", apiBase],
    queryFn: () => fetchFactUnits(apiBase),
    staleTime: 10 * 60_000,
    refetchOnWindowFocus: false,
    retry: 3,
  });
}

export function useZonesQuery(factUnit: number, apiBase: string | null, line?: LineKey) {
  return useQuery({
    queryKey: ["popWorkEntryZones", factUnit, line ?? null, apiBase],
    queryFn: () => fetchZones(factUnit, apiBase, line),
    refetchOnWindowFocus: false,
    retry: 3,
  });
}

export function useWorkersQuery(factUnit: number, apiBase: string | null, line?: LineKey) {
  return useQuery({
    queryKey: ["popWorkEntryWorkers", factUnit, line ?? null, apiBase],
    queryFn: () => fetchWorkers(factUnit, apiBase, line),
    refetchOnWindowFocus: false,
    retry: 3,
  });
}

export function usePlansQuery(
  params: {
    factUnit: number;
    procLocSeq: number | null;
    startDate: string;
    endDate: string;
    prodPlanNo?: string;
    // 결함2 — HasProcError는 line 지정 여부와 무관하게 항상 응답에 붙는다
    // (../_lib/api.ts fetchPlans 참고). line 자체는 라인 전용 페이지 식별 용도.
    line?: LineKey;
  },
  apiBase: string | null,
  isHidden: boolean,
) {
  return useQuery({
    queryKey: [
      "popWorkEntryPlans",
      params.factUnit,
      params.procLocSeq,
      params.startDate,
      params.endDate,
      params.prodPlanNo ?? "",
      params.line ?? null,
      apiBase,
    ],
    queryFn: () =>
      fetchPlans(
        {
          factUnit: params.factUnit,
          procLocSeq: params.procLocSeq as number,
          startDate: params.startDate,
          endDate: params.endDate,
          prodPlanNo: params.prodPlanNo,
          line: params.line,
        },
        apiBase,
      ),
    enabled: params.procLocSeq != null,
    // 원화면 Lua: 5초 주기 자동 재조회 (SetTimeoutPgmMethod 5000)
    refetchInterval: () => (isHidden ? false : PLANS_REFRESH_MS),
    refetchOnWindowFocus: false,
    retry: 3,
  });
}

export function useProcsQuery(
  params: {
    factUnit: number;
    procLocSeq: number | null;
    prodPlanSeq: number | null;
  },
  apiBase: string | null,
) {
  return useQuery({
    queryKey: [
      "popWorkEntryProcs",
      params.factUnit,
      params.procLocSeq,
      params.prodPlanSeq,
      apiBase,
    ],
    queryFn: () =>
      fetchProcs(
        {
          factUnit: params.factUnit,
          procLocSeq: params.procLocSeq as number,
          prodPlanSeq: params.prodPlanSeq as number,
        },
        apiBase,
      ),
    enabled: params.procLocSeq != null && params.prodPlanSeq != null,
    refetchOnWindowFocus: false,
    retry: 3,
  });
}

export function useProcWorkersQuery(
  params: {
    factUnit: number;
    prodPlanSeq: number | null;
    procTypeSeq: number | null;
    procSeq: number | null;
  },
  apiBase: string | null,
) {
  return useQuery({
    queryKey: [
      "popWorkEntryProcWorkers",
      params.factUnit,
      params.prodPlanSeq,
      params.procTypeSeq,
      params.procSeq,
      apiBase,
    ],
    queryFn: () =>
      fetchProcWorkers(
        {
          factUnit: params.factUnit,
          prodPlanSeq: params.prodPlanSeq as number,
          procTypeSeq: params.procTypeSeq as number,
          procSeq: params.procSeq as number,
        },
        apiBase,
      ),
    enabled:
      params.prodPlanSeq != null &&
      params.procTypeSeq != null &&
      params.procSeq != null,
    refetchOnWindowFocus: false,
    retry: 3,
  });
}
