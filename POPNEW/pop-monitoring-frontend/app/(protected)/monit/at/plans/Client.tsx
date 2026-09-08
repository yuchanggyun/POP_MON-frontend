// app/(protected)/monit/at/plans/Client.tsx
"use client";

import { useMemo, useState } from "react";
import TopBar from "../../_shared/_components/TopBar";
import type { GridStats } from "../../_shared/_lib/types";
import ViewSwitcher from "../_components/ViewSwitcher";
import PlanProgressRow from "../_components/PlanProgressRow";
import { useAtMonitQuery } from "../_hooks/useAtMonitQuery";
import {
  STATUS_BADGE_CLASSES,
  STATUS_BADGE_FALLBACK,
} from "../_lib/constants";
import { buildPlansView, PLAN_STATUS_KEYS } from "../_lib/plans";
import type { AtPlanCard } from "../_lib/plans";
import type { AtDeliveryRiskLevel } from "../_lib/types";
import { formatTime } from "../_lib/utils";

/**
 * 납기리스크 필터 칩 (규칙 v1 — 기준선 18일 × 스텝진행률, 백엔드 산출).
 * 클릭 시 해당 레벨만 표시, 재클릭 해제. 구백엔드(riskCounts null)면 밴드 숨김.
 */
const RISK_CHIPS: {
  level: AtDeliveryRiskLevel;
  label: string;
  cls: string;
  activeCls: string;
}[] = [
  {
    level: "risk",
    label: "지연위험",
    cls: "bg-red-50 border-red-300 text-red-700",
    activeCls: "ring-2 ring-red-400",
  },
  {
    level: "warn",
    label: "주의",
    cls: "bg-orange-50 border-orange-300 text-orange-700",
    activeCls: "ring-2 ring-orange-400",
  },
  {
    level: "ok",
    label: "정상",
    cls: "bg-emerald-50 border-emerald-300 text-emerald-700",
    activeCls: "ring-2 ring-emerald-400",
  },
];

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
  // 납기리스크 필터 (null=전체). 전체는 상태 우선 정렬 유지(TV 뷰 안정성),
  // 리스크 필터 시에는 v2 우선순위 점수(로트수량·경과 가중) 내림차순으로 조치순 정렬.
  const [riskFilter, setRiskFilter] = useState<AtDeliveryRiskLevel | null>(
    null,
  );
  const visibleCards = useMemo(() => {
    if (!riskFilter) return view.cards;
    return view.cards
      .filter((card) => card.deliveryRisk?.level === riskFilter)
      .sort(
        (a, b) =>
          (b.deliveryRisk?.priorityScore ?? 0) -
          (a.deliveryRisk?.priorityScore ?? 0),
      );
  }, [view.cards, riskFilter]);
  const riskCounts = view.riskCounts;
  const showSkeleton = loading && view.cards.length === 0;
  const columns = splitColumns(visibleCards);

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

        {/* 납기리스크 칩 (규칙 v1) — 클릭 필터, 재클릭 해제 */}
        {riskCounts && (
          <>
            <span className="mx-1 h-5 w-px bg-slate-300" aria-hidden="true" />
            <span className="text-[13px] font-bold text-slate-500">
              납기리스크
            </span>
            {RISK_CHIPS.map((chip) => (
              <button
                key={chip.level}
                type="button"
                data-risk-chip={chip.level}
                onClick={() =>
                  setRiskFilter((prev) =>
                    prev === chip.level ? null : chip.level,
                  )
                }
                className={`cursor-pointer rounded-lg border px-3 py-1.5 text-[16px] leading-none font-bold transition ${chip.cls} ${
                  riskFilter === chip.level ? chip.activeCls : ""
                }`}
              >
                {chip.label}{" "}
                <span className="tabular-nums">{riskCounts[chip.level]}</span>
              </button>
            ))}
            {riskFilter && (
              <span className="text-[13px] font-semibold text-slate-400">
                {visibleCards.length}행 표시 중 · 칩 재클릭으로 해제
              </span>
            )}
          </>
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

        {!showSkeleton && visibleCards.length > 0 && (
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

        {!loading && visibleCards.length === 0 && (
          <div className="px-5 py-10 text-center text-[16px] font-semibold text-slate-400">
            {riskFilter
              ? "해당 리스크 레벨의 생산계획이 없습니다"
              : "표시할 생산계획이 없습니다"}
          </div>
        )}
      </main>
    </div>
  );
}
