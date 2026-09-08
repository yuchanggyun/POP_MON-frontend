// app/(protected)/monit/_shared/_hooks/useMonitGridQuery.ts
"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import type { GridStatus } from "../_lib/types";
import {
  fetchCpGrid,
  formatDateParam,
  type CpGridEndpoint,
  type CpGridShape,
  type CpGridSource,
  type CpGridWindow,
} from "../_lib/monitGridApi";
import { useCpGridStore } from "@/store/cp-grid.store";

/** 사업부 기본값 = CP(2). DR=6 · FE=3 · AT=4 는 호출부가 넘긴다. */
const DEFAULT_FACT_UNIT = 2 as const;

type MonitGridQueryOptions = {
  /** 생산사업장(_TDAFactUnit.FactUnit). 미지정 시 CP(2). */
  factUnit?: number;
  source?: CpGridSource;
  window?: CpGridWindow;
  date?: string | Date;
  shape?: CpGridShape;
  endpoint?: CpGridEndpoint;
};

export function useMonitGridQuery(options: MonitGridQueryOptions = {}) {
  const factUnit = options.factUnit ?? DEFAULT_FACT_UNIT;
  const source = options.source ?? "legacy";
  const gridWindow =
    source === "monitoring" ? options.window ?? "realtime" : undefined;
  const gridShape =
    source === "monitoring" ? options.shape ?? "monitoring" : undefined;
  const gridDate =
    source === "monitoring" && gridWindow === "daily"
      ? formatDateParam(options.date)
      : undefined;
  const gridEndpoint = source === "monitoring" ? options.endpoint : undefined;
  const isPaused = useCpGridStore((s) => s.isPaused);
  const refreshInterval = useCpGridStore((s) => s.refreshInterval);
  const setIsPaused = useCpGridStore((s) => s.setIsPaused);

  const query = useQuery({
    queryKey: [
      "monitGrid",
      factUnit,
      source,
      gridWindow,
      gridDate,
      gridShape,
      gridEndpoint,
    ],
    queryFn: () =>
      fetchCpGrid(factUnit, {
        source,
        window: gridWindow,
        date: gridDate,
        shape: gridShape,
        endpoint: gridEndpoint,
      }),
    refetchInterval: () => (isPaused ? false : refreshInterval),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: (failureCount) => {
      return failureCount < 24;
    },
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
  });

  const rows = query.data ?? [];
  const prevIsErrorRef = useRef(query.isError);
  const prevIsSuccessRef = useRef(query.isSuccess);

  useEffect(() => {
    if (query.isSuccess && !prevIsSuccessRef.current) {
      if (isPaused) {
        setIsPaused(false);
      }
    }
    prevIsSuccessRef.current = query.isSuccess;
  }, [query.isSuccess, isPaused, setIsPaused]);

  useEffect(() => {
    if (query.isError && !prevIsErrorRef.current) {
      setIsPaused(true);
    }
    prevIsErrorRef.current = query.isError;
  }, [query.isError, setIsPaused]);

  const isUpdating = query.isFetching && !query.isLoading;
  const status: GridStatus = isPaused
    ? "paused"
    : query.isError
    ? "paused"
    : isUpdating
    ? "updating"
    : "live";
  const lastUpdated = query.dataUpdatedAt ? new Date(query.dataUpdatedAt) : null;

  return {
    rows,
    loading: query.isLoading,
    status,
    error: query.isError ? "데이터를 불러오지 못했습니다." : null,
    lastUpdated,
    refetch: query.refetch,
  };
}
