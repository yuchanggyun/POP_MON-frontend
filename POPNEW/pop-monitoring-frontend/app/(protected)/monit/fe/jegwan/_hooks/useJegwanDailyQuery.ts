// app/(protected)/monit/fe/jegwan/_hooks/useJegwanDailyQuery.ts
"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { GridStatus } from "../../../_shared/_lib/types";
import type { JegwanDaily } from "../_lib/types";
import { fetchJegwanDaily } from "../_lib/jegwanApi";
import { REFRESH_MS } from "../_lib/constants";

export function useJegwanDailyQuery(date: string | null) {
  // 문서 hidden 시 자동 갱신 일시정지 (monit/fe 관용구)
  const [isHidden, setIsHidden] = useState(false);

  // ?apiBase= 진단용 오버라이드 (백엔드 배포 포트 확정 전 임시 검증 경로)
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
    queryKey: ["feJegwanDaily", date ?? "auto", apiBase],
    queryFn: () => fetchJegwanDaily(date, apiBase),
    refetchInterval: () => (isHidden ? false : REFRESH_MS),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: (failureCount) => failureCount < 24,
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
  });

  const data: JegwanDaily | null = query.data ?? null;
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
    data,
    loading: query.isLoading,
    status,
    error: query.isError ? "데이터 로딩 실패" : null,
    lastUpdated,
    refetch: query.refetch,
  };
}
