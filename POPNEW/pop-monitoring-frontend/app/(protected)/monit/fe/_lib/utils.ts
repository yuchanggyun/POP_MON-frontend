// app/(protected)/monit/fe/_lib/utils.ts

import type { GridStats } from "../../_shared/_lib/types";
import type { FeCard } from "./types";
import { IDLE_NAME, STANDARD_WORK_HOURS } from "./constants";

/**
 * 통계 (비가동 제외 — 구버전 todayfe 집계 범위 유지)
 * - 활성 공정: 비가동 제외 카드 수
 * - 총 작업인원: 작업자 이름 distinct
 * - 기준 공수: 작업인원 × 8.5h
 * - 총 투입공수: 카드별 투입공수 합
 */
export const calculateFeStats = (
  cardsByName: Map<string, FeCard[]>,
): GridStats => {
  const workerNames = new Set<string>();
  let totalHours = 0;
  let activeProcs = 0;

  cardsByName.forEach((cards, name) => {
    if (name === IDLE_NAME) return;
    cards.forEach((card) => {
      activeProcs += 1;
      card.workerNames.forEach((n) => workerNames.add(n));
      const h = Number.parseFloat(card.hours);
      if (!Number.isNaN(h)) totalHours += h;
    });
  });

  return {
    totalWorkers: workerNames.size,
    totalHours,
    activeProcs,
    standardManHours: workerNames.size * STANDARD_WORK_HOURS,
    workerHoursArray: [],
  };
};

export const formatTime = (date: Date | null): string => {
  if (!date) return "-";
  return new Intl.DateTimeFormat("ko-KR", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
};
