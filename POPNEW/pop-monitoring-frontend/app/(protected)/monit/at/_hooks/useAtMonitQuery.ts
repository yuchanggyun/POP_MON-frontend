// app/(protected)/monit/at/_hooks/useAtMonitQuery.ts
"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { GridStatus } from "../../_shared/_lib/types";
import type { AtGridRow, AtProcStatus, AtWorkTimeRow } from "../_lib/types";
import {
  fetchAtLiveStatus,
  fetchAtProcStatus,
  fetchAtTodayGrid,
  fetchAtWorkTimes,
} from "../_lib/atApi";
import { FACT_UNIT, REFRESH_MS } from "../_lib/constants";

const RETRY = (failureCount: number) => failureCount < 24;
const RETRY_DELAY = (attemptIndex: number) =>
  Math.min(1000 * 2 ** attemptIndex, 30000);

/**
 * 뷰 모드별 데이터 소스 (SP 의미 실측 2026-07-06):
 * - today   = today-grid(금일 작업 전부, 종료 포함) + live(시작시간 부가) + proc-status
 * - live    = live-status(현재 작업중만) + proc-status
 * - waiting = proc-status만 (미진행 공정 필터는 뷰 레이어)
 * - plans   = proc-status만 (플랜×위치 행 그룹핑은 뷰 레이어)
 */
export type AtMonitMode = "today" | "live" | "waiting" | "plans";

export function useAtMonitQuery(mode: AtMonitMode = "today") {
  // 문서 hidden 시 자동 갱신 일시정지 (fe 관용구 동일)
  const [isHidden, setIsHidden] = useState(false);

  useEffect(() => {
    const onVisibility = () => setIsHidden(document.hidden);
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () =>
      document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const commonOptions = {
    refetchInterval: () => (isHidden ? false : REFRESH_MS),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: RETRY,
    retryDelay: RETRY_DELAY,
  } as const;

  const wantDaily = mode === "today";
  const wantLive = mode === "today" || mode === "live";

  const dailyQuery = useQuery({
    queryKey: ["atTodayGrid", FACT_UNIT],
    queryFn: fetchAtTodayGrid,
    ...commonOptions,
    enabled: wantDaily,
  });

  const liveQuery = useQuery({
    queryKey: ["atLiveStatus", FACT_UNIT],
    queryFn: fetchAtLiveStatus,
    ...commonOptions,
    enabled: wantLive,
  });

  const procStatusQuery = useQuery({
    queryKey: ["atProcStatus", FACT_UNIT],
    queryFn: fetchAtProcStatus,
    ...commonOptions,
  });

  // 금일 뷰 전용: 시작~종료 시각 (작업자 세션 원천)
  const workTimesQuery = useQuery({
    queryKey: ["atWorkTimes", FACT_UNIT],
    queryFn: fetchAtWorkTimes,
    ...commonOptions,
    enabled: wantDaily,
  });

  // 비활성 쿼리는 로딩/갱신 판정과 refetch 대상에서 제외
  const queries = [
    ...(wantDaily ? [dailyQuery, workTimesQuery] : []),
    ...(wantLive ? [liveQuery] : []),
    procStatusQuery,
  ];
  const loading = queries.some((q) => q.isLoading);
  const isUpdating = queries.some((q) => q.isFetching && !q.isLoading);
  const status: GridStatus = isHidden
    ? "paused"
    : isUpdating
      ? "updating"
      : "live";

  const updatedAtMs = Math.max(...queries.map((q) => q.dataUpdatedAt));

  // 비활성 쿼리의 캐시 잔존 데이터가 다른 뷰에 새어들지 않게 빈 배열 고정
  const dailyRows: AtGridRow[] = wantDaily ? (dailyQuery.data ?? []) : [];
  const liveRows: AtGridRow[] = wantLive ? (liveQuery.data ?? []) : [];
  const workTimes: AtWorkTimeRow[] = wantDaily
    ? (workTimesQuery.data ?? [])
    : [];
  const procStatus: AtProcStatus | null = procStatusQuery.data ?? null;

  return {
    dailyRows,
    liveRows,
    workTimes,
    procStatus,
    loading,
    status,
    error: queries.some((q) => q.isError) ? "데이터 로딩 실패" : null,
    lastUpdated: updatedAtMs > 0 ? new Date(updatedAtMs) : null,
    refetch: () => {
      queries.forEach((q) => {
        void q.refetch();
      });
    },
  };
}
