// app/(protected)/monit/at/_components/AtMonitView.tsx
"use client";

import { useMemo } from "react";
import TopBar from "../../cp/_components/TopBar";
import { useAtMonitQuery } from "../_hooks/useAtMonitQuery";
import { mergeAtData } from "../_lib/merge";
import { calculateAtStats, formatTime } from "../_lib/utils";
import {
  UNMATCHED_ACCENT,
  UNMATCHED_NAME,
  UNMATCHED_TINT,
} from "../_lib/constants";
import LocationSection from "./LocationSection";
import AtWorkCard from "./AtWorkCard";
import ViewSwitcher from "./ViewSwitcher";

/**
 * 금일/실시간 공용 뷰 (SP 의미 실측 2026-07-06 기준):
 * - today: today-grid 행 전부(작업 종료건 포함)가 카드가 되고,
 *   live-status는 동일 키 카드에 시작시간 뱃지만 부가한다 (live ⊆ today).
 * - live: live-status(현재 작업중)만 카드로 렌더링, 시작시간 강조.
 */
export type AtMonitViewMode = "today" | "live";

const MODE_TITLE: Record<AtMonitViewMode, string> = {
  today: "금일 생산 공정 모니터링",
  live: "실시간 생산 공정 모니터링",
};

const MODE_EMPTY: Record<AtMonitViewMode, string> = {
  today: "표시할 작업 데이터가 없습니다",
  live: "현재 작업중인 공정이 없습니다",
};

export default function AtMonitView({ mode }: { mode: AtMonitViewMode }) {
  const {
    dailyRows,
    liveRows,
    workTimes,
    procStatus,
    loading,
    status,
    error,
    lastUpdated,
    refetch,
  } = useAtMonitQuery(mode);

  // 카드 × 수량(proc-status) 병합 — ProcLocSeq 기준 위치 배치.
  // today: daily 기반 + live 덮어쓰기(시작시간 부가) + work-times(시작~종료 시각)
  // / live: live만 (시각 집계 미적용 — 실시간 뷰 표기 불변).
  const merged = useMemo(
    () =>
      mergeAtData(
        mode === "today" ? dailyRows : [],
        liveRows,
        procStatus,
        mode === "today" ? workTimes : [],
      ),
    [mode, dailyRows, liveRows, procStatus, workTimes],
  );

  const allCards = useMemo(
    () => [...merged.sections.flatMap((s) => s.cards), ...merged.unmatched],
    [merged],
  );
  const stats = useMemo(() => calculateAtStats(allCards), [allCards]);

  const showSkeleton = loading && allCards.length === 0;
  const highlightStart = mode === "live";

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F8FB] text-slate-900">
      <TopBar
        stats={stats}
        status={status}
        lastUpdated={formatTime(lastUpdated)}
        error={error}
        onRefresh={() => refetch()}
        title={MODE_TITLE[mode]}
        subtitle="AT 브레이커 라인"
      />

      <ViewSwitcher active={mode} />

      {/* 본문: 4개 위치 컬럼 고정 — 사상장 | 세척장 | 파워셀조립 | 브라켓 조립 */}
      <main className="flex flex-1 flex-col gap-3 px-5 pt-3 pb-5">
        <div className="grid flex-1 grid-cols-4 items-stretch gap-3">
          {merged.sections.map(({ def, cards }) => (
            <LocationSection
              key={def.procLocSeq}
              title={def.name}
              cards={cards}
              accent={def.accent}
              tint={def.tint}
              skeleton={showSkeleton}
              getKey={(card) => card.sourceKey}
              renderCard={(card, ctx) => (
                <AtWorkCard
                  card={card}
                  tint={ctx.tint}
                  accentDark={ctx.accentDark}
                  highlightStart={highlightStart}
                />
              )}
            />
          ))}
        </div>

        {/* 위치 매칭 실패 카드 보존 섹션 (데이터 유실 방지) */}
        {merged.unmatched.length > 0 && (
          <LocationSection
            title={UNMATCHED_NAME}
            cards={merged.unmatched}
            accent={UNMATCHED_ACCENT}
            tint={UNMATCHED_TINT}
            getKey={(card) => card.sourceKey}
            renderCard={(card, ctx) => (
              <AtWorkCard
                card={card}
                tint={ctx.tint}
                accentDark={ctx.accentDark}
                highlightStart={highlightStart}
              />
            )}
          />
        )}

        {!loading && allCards.length === 0 && (
          <div className="px-5 py-10 text-center text-[16px] font-semibold text-slate-400">
            {MODE_EMPTY[mode]}
          </div>
        )}
      </main>
    </div>
  );
}
