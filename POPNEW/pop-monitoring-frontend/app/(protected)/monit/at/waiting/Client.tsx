// app/(protected)/monit/at/waiting/Client.tsx
"use client";

import { useMemo } from "react";
import TopBar from "../../cp/_components/TopBar";
import type { GridStats } from "../../cp/_lib/types";
import { useAtMonitQuery } from "../_hooks/useAtMonitQuery";
import { buildWaitingView } from "../_lib/waiting";
import { formatTime } from "../_lib/utils";
import {
  UNMATCHED_ACCENT,
  UNMATCHED_NAME,
  UNMATCHED_TINT,
} from "../_lib/constants";
import CarryoverFossilBar from "../_components/CarryoverFossilBar";
import ViewSwitcher from "../_components/ViewSwitcher";
import WaitingLocationSection, {
  waitingGridCols,
} from "../_components/WaitingLocationSection";

/** 대기 뷰는 작업자/공수 개념이 없어 TopBar 스탯을 숨긴다 (CP waiting 관용구) */
const EMPTY_STATS: GridStats = {
  totalWorkers: 0,
  totalHours: 0,
  activeProcs: 0,
  standardManHours: 0,
  workerHoursArray: [],
};

/**
 * /monit/at/waiting — 공정 대기 현황 (4K 한 화면 수용 재설계 2026-07-06):
 * proc-status의 미진행+부분진행 공정을 4구역 × 섹션 내부 멀티칸 그리드로 표시.
 * 구역 폭은 내부 칸수(=건수 비례)에 따라 fr 배분하고, 페이지는 h-screen 고정 —
 * 4K(2160px)에서 세로 스크롤 없이 전량 표시, 1080p 등 낮은 해상도나
 * 데이터 폭증일은 컬럼 내부 스크롤로 강등한다 (유실 없음).
 * 대기 정의 근거는 _lib/waiting.ts 주석 (2026-07-06 실측) 참조.
 */
export default function AtWaitingClient() {
  const { procStatus, loading, status, error, lastUpdated, refetch } =
    useAtMonitQuery("waiting");

  const waiting = useMemo(() => buildWaitingView(procStatus), [procStatus]);
  const showSkeleton = loading && waiting.totalCount === 0;

  // 구역별 내부 칸수 → 4구역 폭을 칸수 비례(fr)로 배분해 카드 폭을 균질화
  const colCounts = waiting.sections.map(({ cards }) =>
    waitingGridCols(cards.length),
  );
  const gridTemplate = colCounts.map((c) => `${c}fr`).join(" ");

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#F6F8FB] text-slate-900">
      <TopBar
        stats={EMPTY_STATS}
        status={status}
        lastUpdated={formatTime(lastUpdated)}
        error={error}
        onRefresh={() => refetch()}
        title="공정 대기 현황"
        subtitle="AT 브레이커 라인"
        hideStats
      />

      <ViewSwitcher active="waiting" />

      {/* 본문: 4개 위치 컬럼 고정 — 사상장 | 세척장 | 파워셀조립 | 브라켓 조립.
          폭은 내부 칸수 비례 fr 배분 (예: 2fr 3fr 2fr 1fr) */}
      <main className="flex min-h-0 flex-1 flex-col gap-3 px-5 pt-3 pb-3">
        <div
          className="grid min-h-0 flex-1 items-stretch gap-3"
          style={{ gridTemplateColumns: gridTemplate }}
        >
          {waiting.sections.map(({ def, cards }, i) => (
            <WaitingLocationSection
              key={def.procLocSeq}
              title={def.name}
              cards={cards}
              accent={def.accent}
              tint={def.tint}
              cols={colCounts[i]}
              skeleton={showSkeleton}
            />
          ))}
        </div>

        {/* 위치 매칭 실패 카드 보존 섹션 (데이터 유실 방지, 높이 상한 내 스크롤) */}
        {waiting.unmatched.length > 0 && (
          <WaitingLocationSection
            title={UNMATCHED_NAME}
            cards={waiting.unmatched}
            accent={UNMATCHED_ACCENT}
            tint={UNMATCHED_TINT}
            className="max-h-[220px] shrink-0"
          />
        )}

        {!loading && waiting.totalCount === 0 && (
          <div className="px-5 py-10 text-center text-[16px] font-semibold text-slate-400">
            대기 중인 공정이 없습니다
          </div>
        )}

        {/* 이월 fossil 카운트 뱃지 + 토글 목록 (60일 무활동 컷 제외분) */}
        <CarryoverFossilBar carryover={waiting.carryover} />
      </main>
    </div>
  );
}
