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
import LocationSection from "../_components/LocationSection";
import WaitingCard from "../_components/WaitingCard";
import ViewSwitcher from "../_components/ViewSwitcher";

/** 대기 뷰는 작업자/공수 개념이 없어 TopBar 스탯을 숨긴다 (CP waiting 관용구) */
const EMPTY_STATS: GridStats = {
  totalWorkers: 0,
  totalHours: 0,
  activeProcs: 0,
  standardManHours: 0,
  workerHoursArray: [],
};

/**
 * /monit/at/waiting — 공정 대기 현황:
 * proc-status의 미진행 공정을 4구역 레이아웃에 표시.
 * 대기 정의 근거는 _lib/waiting.ts 주석 (2026-07-06 실측) 참조.
 */
export default function AtWaitingClient() {
  const { procStatus, loading, status, error, lastUpdated, refetch } =
    useAtMonitQuery("waiting");

  const waiting = useMemo(() => buildWaitingView(procStatus), [procStatus]);
  const showSkeleton = loading && waiting.totalCount === 0;

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F8FB] text-slate-900">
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

      {/* 본문: 4개 위치 컬럼 고정 — 사상장 | 세척장 | 파워셀조립 | 브라켓 조립 */}
      <main className="flex flex-1 flex-col gap-3 px-5 pt-3 pb-5">
        <div className="grid flex-1 grid-cols-4 items-stretch gap-3">
          {waiting.sections.map(({ def, cards }) => (
            <LocationSection
              key={def.procLocSeq}
              title={def.name}
              cards={cards}
              accent={def.accent}
              tint={def.tint}
              skeleton={showSkeleton}
              getKey={(card) => card.key}
              renderCard={(card, ctx) => (
                <WaitingCard
                  card={card}
                  tint={ctx.tint}
                  accentDark={ctx.accentDark}
                />
              )}
            />
          ))}
        </div>

        {/* 위치 매칭 실패 카드 보존 섹션 (데이터 유실 방지) */}
        {waiting.unmatched.length > 0 && (
          <LocationSection
            title={UNMATCHED_NAME}
            cards={waiting.unmatched}
            accent={UNMATCHED_ACCENT}
            tint={UNMATCHED_TINT}
            getKey={(card) => card.key}
            renderCard={(card, ctx) => (
              <WaitingCard
                card={card}
                tint={ctx.tint}
                accentDark={ctx.accentDark}
              />
            )}
          />
        )}

        {!loading && waiting.totalCount === 0 && (
          <div className="px-5 py-10 text-center text-[16px] font-semibold text-slate-400">
            대기 중인 공정이 없습니다
          </div>
        )}
      </main>
    </div>
  );
}
