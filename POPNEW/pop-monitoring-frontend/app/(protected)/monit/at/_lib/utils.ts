// app/(protected)/monit/at/_lib/utils.ts

import type { GridStats } from "../../_shared/_lib/types";
import type { AtCard } from "./types";
import { STANDARD_WORK_HOURS } from "./constants";

/**
 * 통계 (FE todayfe 집계 관용구 유지)
 * - 활성 공정: 카드 수
 * - 총 작업인원: 작업자 이름 distinct
 * - 기준 공수: 작업인원 × 8.5h
 * - 총 투입공수: 카드별 투입공수 합
 */
export const calculateAtStats = (cards: AtCard[]): GridStats => {
  const workerNames = new Set<string>();
  let totalHours = 0;

  cards.forEach((card) => {
    card.workerNames.forEach((name) => workerNames.add(name));
    const hours = Number.parseFloat(card.hours);
    if (!Number.isNaN(hours)) totalHours += hours;
  });

  return {
    totalWorkers: workerNames.size,
    totalHours,
    activeProcs: cards.length,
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

/** live 시작시간 "2026-07-06 08:48" → "08:48" (금일이 아닌 경우 원문 유지) */
export const formatStartTime = (startTime: string): string => {
  const match = startTime.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})/);
  if (!match) return startTime;
  const today = new Date();
  const y = String(today.getFullYear()).padStart(4, "0");
  const m = String(today.getMonth() + 1).padStart(2, "0");
  const d = String(today.getDate()).padStart(2, "0");
  return match[1] === `${y}-${m}-${d}` ? match[2] : startTime;
};
