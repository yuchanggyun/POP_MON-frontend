// app/(protected)/monit/hed/wip/_hooks/useWipQuery.ts
"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { BuKey, WipData } from "../_lib/types";
import { fetchWip } from "../_lib/api";

const REFRESH_MS = 5 * 60 * 1000; // 5분 자동갱신 (스펙 §4)

export function useWipQuery(bu: BuKey) {
  // ?apiBase= 진단용 오버라이드 (jegwan 관용구)
  const [apiBase] = useState<string | null>(() =>
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("apiBase")
      : null,
  );

  const query = useQuery<WipData>({
    queryKey: ["hedWip", bu, apiBase],
    queryFn: () => fetchWip(bu, apiBase),
    refetchInterval: REFRESH_MS,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: 1,
  });

  return {
    data: query.data ?? null,
    loading: query.isFetching,
    error: query.isError ? "데이터 로딩 실패" : null,
    refetch: query.refetch,
  };
}
