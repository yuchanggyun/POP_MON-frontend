// app/(protected)/monit/hed/workers/_hooks/useTimeGapQuery.ts
"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { TimeGapData } from "../_lib/gapTypes";
import { fetchTimeGap, TimeGapParams } from "../_lib/gapApi";

export function useTimeGapQuery(params: TimeGapParams | null) {
  // ?apiBase= 진단용 오버라이드 (기존 관용구)
  const [apiBase] = useState<string | null>(() =>
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("apiBase")
      : null,
  );

  const query = useQuery<TimeGapData>({
    queryKey: ["hedTimeGap", params?.bu, params?.date, apiBase],
    queryFn: () => fetchTimeGap(params as TimeGapParams, apiBase),
    enabled: params != null,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: 1,
  });

  return {
    data: query.data ?? null,
    loading: query.isFetching,
    error: query.isError ? "데이터 로딩 실패" : null,
  };
}
