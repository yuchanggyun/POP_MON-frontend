// app/(protected)/monit/fe/_hooks/useFeTodayQuery.ts
"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { GridStatus } from "../../_shared/_lib/types";
import type { FeTodayRow } from "../_lib/types";
import { fetchFeTodayGrid } from "../_lib/feTodayApi";
import { FACT_UNIT, REFRESH_MS } from "../_lib/constants";

export function useFeTodayQuery() {
  // 문서 hidden 시 자동 갱신 일시정지 (cp 관용구의 pause를 visibility 기반으로)
  const [isHidden, setIsHidden] = useState(false);

  useEffect(() => {
    const onVisibility = () => setIsHidden(document.hidden);
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () =>
      document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const query = useQuery({
    queryKey: ["feTodayGrid", FACT_UNIT],
    queryFn: fetchFeTodayGrid,
    refetchInterval: () => (isHidden ? false : REFRESH_MS),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: (failureCount) => failureCount < 24,
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
  });

  const rows: FeTodayRow[] = query.data ?? [];
  const isUpdating = query.isFetching && !query.isLoading;
  const status: GridStatus = isHidden
    ? "paused"
    : isUpdating
      ? "updating"
      : "live";
  const lastUpdated = query.dataUpdatedAt
    ? new Date(query.dataUpdatedAt)
    : null;

  return {
    rows,
    loading: query.isLoading,
    status,
    error: query.isError ? "데이터 로딩 실패" : null,
    lastUpdated,
    refetch: query.refetch,
  };
}
