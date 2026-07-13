"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { AtDashboard } from "../_lib/atTypes";
import { fetchAtDashboard } from "../_lib/atApi";
import { REFRESH_MS } from "../_lib/constants";

export type AtStatus = "live" | "updating" | "paused";

export function useAtDashboardQuery(year: number) {
  // 문서 hidden 시 자동 갱신 일시정지 (monit/hed 관용구)
  const [isHidden, setIsHidden] = useState(false);

  // ?apiBase= 진단용 오버라이드 (jegwan 관용구)
  const [apiBase] = useState<string | null>(() =>
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("apiBase")
      : null,
  );

  useEffect(() => {
    const onVisibility = () => setIsHidden(document.hidden);
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () =>
      document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const query = useQuery({
    queryKey: ["hedAtDashboard", year, apiBase],
    queryFn: () => fetchAtDashboard(year, apiBase),
    refetchInterval: () => (isHidden ? false : REFRESH_MS),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: (failureCount) => failureCount < 24,
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
  });

  const data: AtDashboard | null = query.data ?? null;
  const isUpdating = query.isFetching && !query.isLoading;
  const status: AtStatus = isHidden
    ? "paused"
    : isUpdating
      ? "updating"
      : "live";

  return {
    data,
    loading: query.isLoading,
    status,
    error: query.isError ? "데이터 로딩 실패" : null,
    lastUpdated: query.dataUpdatedAt ? new Date(query.dataUpdatedAt) : null,
    refetch: query.refetch,
  };
}
