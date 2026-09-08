// app/(protected)/monit/_shared/_components/TopBar.tsx
"use client";

import type { GridStats, GridStatus } from "../_lib/types";
import StatCard from "./StatCard";
import { useCpGridStore } from "@/store/cp-grid.store";

const LEGEND_ITEMS: {
  key: string;
  label: string;
  boxClassName: string;
  dotClassName: string;
  textClassName: string;
}[] = [
  {
    key: "in_progress",
    label: "작업 중",
    boxClassName: "bg-emerald-50 border-emerald-200",
    dotClassName: "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.5)]",
    textClassName: "text-emerald-700",
  },
  {
    key: "completed",
    label: "완료",
    boxClassName: "bg-teal-50 border-teal-200",
    dotClassName: "bg-teal-500",
    textClassName: "text-teal-700",
  },
  {
    key: "waiting",
    label: "대기",
    boxClassName: "bg-amber-50 border-amber-200",
    dotClassName: "bg-amber-500",
    textClassName: "text-amber-700",
  },
  {
    key: "wip",
    label: "재공",
    boxClassName: "bg-blue-50 border-blue-200",
    dotClassName: "bg-blue-500",
    textClassName: "text-blue-700",
  },
  {
    key: "error",
    label: "이상 발생",
    boxClassName: "bg-red-50 border-red-200",
    dotClassName: "bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.5)]",
    textClassName: "text-red-700",
  },
];

export default function TopBar({
  stats,
  status,
  lastUpdated,
  error,
  onRefresh,
  title = "실시간 공정 모니터링",
  subtitle = "CP 조립 라인",
  selectedDate,
  onDateChange,
  showStatusLegend,
  hideStats,
  showCompletedLegend,
  hideInProgressLegend,
  hideErrorLegend,
}: {
  stats: GridStats;
  status: GridStatus;
  lastUpdated: string;
  error: string | null;
  onRefresh?: () => void;
  title?: string;
  subtitle?: string;
  selectedDate?: string;
  onDateChange?: (date: string) => void;
  showStatusLegend?: boolean;
  hideStats?: boolean;
  showCompletedLegend?: boolean;
  hideInProgressLegend?: boolean;
  hideErrorLegend?: boolean;
}) {
  const setIsPaused = useCpGridStore((s) => s.setIsPaused);
  const isPaused = status === "paused";

  const visibleLegendItems = LEGEND_ITEMS.filter((item) => {
    if (item.key === "in_progress") return !hideInProgressLegend;
    if (item.key === "completed") return !!showCompletedLegend;
    if (item.key === "error") return !hideErrorLegend;
    return true;
  });

  return (
    <div className="sticky top-0 z-[5] bg-white/85 backdrop-blur border-b border-slate-200 text-slate-900 px-7 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      {/* 상단 헤더 라인 */}
      <div className="flex items-center justify-between gap-4 mb-3">
        {/* 왼쪽: 제목 (한 줄 병기 — 원거리 식별성) */}
        <h1 className="m-0 flex min-w-0 items-baseline text-[28px] leading-tight font-extrabold tracking-tight text-slate-900">
          {subtitle && (
            <>
              <span className="shrink-0 text-slate-500">{subtitle}</span>
              <span className="mx-2 shrink-0 text-slate-300" aria-hidden="true">
                ·
              </span>
            </>
          )}
          <span className="truncate">{title}</span>
        </h1>

        {/* 오른쪽: 상태 및 버튼 */}
        <div className="flex shrink-0 items-center gap-3">
          {/* 날짜 선택기 */}
          {selectedDate !== undefined && onDateChange && (
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => onDateChange(e.target.value)}
              className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold text-[13px] tabular-nums transition-colors hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-400/50"
              title="날짜 선택"
            />
          )}

          <span
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-full font-bold tracking-wider border text-[13px] ${
              status === "paused"
                ? "bg-orange-50 border-orange-200 text-orange-700"
                : status === "updating"
                ? "bg-blue-50 border-blue-200 text-blue-700"
                : "bg-emerald-50 border-emerald-200 text-emerald-700"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                status === "paused"
                  ? "bg-orange-500"
                  : status === "updating"
                  ? "bg-blue-500"
                  : "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.5)]"
              }`}
              aria-hidden="true"
            />
            {status === "paused" ? "일시중지" : status === "updating" ? "갱신중" : "실시간"}
          </span>
          <span className="font-mono text-[13px] tabular-nums text-slate-500">
            {lastUpdated}
          </span>

          {/* 수동 새로고침 버튼 */}
          {onRefresh && (
            <button
              onClick={onRefresh}
              className="p-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 transition-colors inline-flex items-center justify-center"
              title="수동 새로고침"
            >
              <span className="sr-only">새로고침</span>
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 12a9 9 0 0 1 15-6" />
                <path d="M18 3v5h-5" />
                <path d="M21 12a9 9 0 0 1-15 6" />
                <path d="M6 21v-5h5" />
              </svg>
            </button>
          )}

          {/* 재개/일시중지 버튼 */}
          {isPaused && (
            <button
              onClick={() => setIsPaused(false)}
              className="p-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 transition-colors inline-flex items-center justify-center"
              title="자동 갱신 재개"
            >
              <span className="sr-only">재개</span>
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="currentColor"
              >
                <path d="M8 5v14l11-7z" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* 통계 카드 */}
      {!hideStats && (
        <div className="grid grid-cols-4 gap-3">
          <StatCard
            icon="process"
            label="활성 공정"
            value={String(stats.activeProcs)}
            unit="개"
            accent="#2B6CB0"
          />
          <StatCard
            icon="workers"
            label="총 작업인원"
            value={String(stats.totalWorkers)}
            unit="명"
            accent="#B45309"
          />
          <StatCard
            icon="standard"
            label="기준 공수"
            value={stats.standardManHours.toFixed(1)}
            unit="h"
            accent="#047857"
          />
          <StatCard
            icon="hours"
            label="총 투입공수"
            value={stats.totalHours.toFixed(1)}
            unit="h"
            accent="#9D174D"
          />
        </div>
      )}

      {/* 상태 범례 */}
      {showStatusLegend && (
        <div className="mt-3 flex items-center gap-3">
          <span className="text-[13px] text-slate-500 font-semibold">상태</span>
          <div className="flex items-center gap-2">
            {visibleLegendItems.map((item) => (
              <div
                key={item.key}
                className={`flex items-center gap-2 px-3 py-1 rounded-lg border ${item.boxClassName}`}
              >
                <span
                  className={`w-2.5 h-2.5 rounded-full ${item.dotClassName}`}
                  aria-hidden="true"
                />
                <span className={`text-[13px] font-semibold ${item.textClassName}`}>
                  {item.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 에러 메시지 */}
      {error && (
        <div className="mt-3 flex items-center gap-2 px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 font-semibold text-[13px]">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-4 w-4 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <path d="M12 9v4M12 17h.01" />
          </svg>
          {error}
        </div>
      )}
    </div>
  );
}
