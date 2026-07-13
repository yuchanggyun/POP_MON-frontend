// app/(protected)/monit/hed/workers/_hooks/useWorkerStatusQuery.ts
"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { WorkerStatusData } from "../_lib/types";
import { fetchWorkerStatus, WorkerStatusParams } from "../_lib/api";

export function useWorkerStatusQuery(params: WorkerStatusParams | null) {
  // ?apiBase= 진단용 오버라이드 (jegwan 관용구)
  const [apiBase] = useState<string | null>(() =>
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("apiBase")
      : null,
  );

  const query = useQuery<WorkerStatusData>({
    queryKey: ["hedWorkerStatus", params?.bu, params?.from, params?.to, apiBase],
    queryFn: () => fetchWorkerStatus(params as WorkerStatusParams, apiBase),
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
