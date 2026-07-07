// app/(protected)/monit/at/plans/Client.tsx
"use client";

import { useMemo } from "react";
import TopBar from "../../cp/_components/TopBar";
import type { GridStats } from "../../cp/_lib/types";
import ViewSwitcher from "../_components/ViewSwitcher";
import PlanProgressRow from "../_components/PlanProgressRow";
import { useAtMonitQuery } from "../_hooks/useAtMonitQuery";
import {
  STATUS_BADGE_CLASSES,
  STATUS_BADGE_FALLBACK,
} from "../_lib/constants";
import { buildPlansView, PLAN_STATUS_KEYS } from "../_lib/plans";
import type { AtPlanCard } from "../_lib/plans";
import { formatTime } from "../_lib/utils";

/** 계획진행 뷰는 작업자/공수 개념이 없어 TopBar 스탯을 숨긴다 (waiting 관용구) */
const EMPTY_STATS: GridStats = {
  totalWorkers: 0,
  totalHours: 0,
  activeProcs: 0,
  standardManHours: 0,
  workerHoursArray: [],
};

/**
 * 단일 컬럼 최대 행수 (4K 2160px 실측 산정 2026-07-06):
 * TopBar+스위처+집계밴드 제외 가용높이 ≈ 1830px, 행 pitch ≈ 70px(62+gap 8)
 * → 26행. 초과 시 2컬럼 배분, 그래도 넘치면(1080p 포함) 내부 스크롤 강등.
 */
const MAX_ROWS_PER_COL = 26;

/** 정렬 순서 유지 컬럼-우선 분배: 앞쪽 절반 = 1컬럼, 뒤쪽 절반 = 2컬럼 */
const splitColumns = (cards: AtPlanCard[]): AtPlanCard[][] => {
  if (cards.length <= MAX_ROWS_PER_COL) return [cards];
  const half = Math.ceil(cards.length / 2);
  return [cards.slice(0, half), cards.slice(half)];
};

/**
 * /monit/at/plans — 생산계획 진행 현황 (2026-07-06 신설):
 * proc-status plans[] 원본 행(생산계획 × 위치) 그대로를 1행 카드로,
 * 각 행에 (prodPlanSeq, procLocSeq) 일치 공정들을 스텝 칩으로 나열한다.
 * 정렬: 작업중 → 부분진행 → 미진행 → 전체완료, 그 안에서 플랜번호 내림차순.
 * 4K(2160px) 한 화면 수용 — 초과분은 2컬럼 → 내부 스크롤 순으로 강등.
 */
export default function AtPlansClient() {
  const { procStatus, loading, status, error, lastUpdated, refetch } =
    useAtMonitQuery("plans");

  const view = useMemo(() => buildPlansView(procStatus), [procStatus]);
  const showSkeleton = loading && view.cards.length === 0;
  const columns = splitColumns(view.cards);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#F6F8FB] text-slate-900">
      <TopBar
        stats={EMPTY_STATS}
        status={status}
        lastUpdated={formatTime(lastUpdated)}
        error={error}
        onRefresh={() => refetch()}
        title="생산계획 진행 현황"
        subtitle="AT 브레이커 라인"
        hideStats
      />

      <ViewSwitcher active="plans" />

      {/* 집계 밴드: 플랜(×위치) 행 상태별 카운트 — 뱃지 팔레트와 동일 문법 */}
      <div
        className="flex shrink-0 flex-wrap items-center gap-2 px-5 pt-2"
        data-testid="plan-summary-band"
      >
        <span className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[16px] leading-none font-bold text-slate-700">
          전체{" "}
          <span className="tabular-nums" data-testid="plan-total-count">
            {view.planRowCount}
          </span>
        </span>
        {PLAN_STATUS_KEYS.map((key) => (
          <span
            key={key}
            data-status-count={key}
            className={`rounded-lg border px-3 py-1.5 text-[16px] leading-none font-bold ${
              STATUS_BADGE_CLASSES[key] ?? STATUS_BADGE_FALLBACK
            }`}
          >
            {key}{" "}
            <span className="tabular-nums">{view.statusCounts[key]}</span>
          </span>
        ))}
        {view.otherStatusCount > 0 && (
          <span
            className={`rounded-lg border px-3 py-1.5 text-[16px] leading-none font-bold ${STATUS_BADGE_FALLBACK}`}
          >
            기타{" "}
            <span className="tabular-nums">{view.otherStatusCount}</span>
          </span>
        )}
      </div>

      {/* 본문: 플랜 행 리스트 (26행 초과 시 2컬럼, 그래도 초과 시 내부 스크롤) */}
      <main className="min-h-0 flex-1 overflow-y-auto px-5 pt-2 pb-3">
        {showSkeleton && (
          <div className="flex flex-col gap-2" aria-hidden="true">
            {Array.from({ length: 8 }, (_, i) => (
              <div
                key={i}
                className="min-h-[62px] animate-pulse rounded-xl border border-transparent bg-[#EEF2F6]"
              />
            ))}
          </div>
        )}

        {!showSkeleton && view.cards.length > 0 && (
          <div
            className={`grid items-start gap-x-3 ${
              columns.length === 2 ? "grid-cols-2" : "grid-cols-1"
            }`}
          >
            {columns.map((columnCards, i) => (
              <ul key={i} className="m-0 flex list-none flex-col gap-2 p-0">
                {columnCards.map((card) => (
                  <PlanProgressRow key={card.key} card={card} />
                ))}
              </ul>
            ))}
          </div>
        )}

        {!loading && view.cards.length === 0 && (
          <div className="px-5 py-10 text-center text-[16px] font-semibold text-slate-400">
            표시할 생산계획이 없습니다
          </div>
        )}
      </main>
    </div>
  );
}
