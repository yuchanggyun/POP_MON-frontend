// app/(protected)/monit/fe/Client.tsx
"use client";

import { useMemo } from "react";
import TopBar from "../cp/_components/TopBar";
import { useFeTodayQuery } from "./_hooks/useFeTodayQuery";
import { groupCardsByProcName } from "./_lib/parse";
import { calculateFeStats, formatTime } from "./_lib/utils";
import {
  IDLE_ACCENT,
  IDLE_NAME,
  IDLE_TINT,
  KNOWN_NAMES,
  PROC_ACCENT_COLORS,
  PROC_TINT_COLORS,
  SECTIONS,
} from "./_lib/constants";
import ProcessSection from "./_components/ProcessSection";
import IdlePanel from "./_components/IdlePanel";

export default function FeTodayClient() {
  const { rows, loading, status, error, lastUpdated, refetch } =
    useFeTodayQuery();

  // 공정명 기준 카드 그룹핑 (컬럼≠공정 1:1)
  const cardsByName = useMemo(() => groupCardsByProcName(rows), [rows]);

  // 알려진 섹션에 매핑되지 않은 신규 공정명 → 자동 섹션 (데이터 유실 방지)
  const unknownSections = useMemo(
    () => Array.from(cardsByName.keys()).filter((name) => !KNOWN_NAMES.has(name)),
    [cardsByName],
  );

  const stats = useMemo(() => calculateFeStats(cardsByName), [cardsByName]);
  const lastText = formatTime(lastUpdated);
  const showSkeleton = loading && rows.length === 0;

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F8FB] text-slate-900">
      <TopBar
        stats={stats}
        status={status}
        lastUpdated={lastText}
        error={error}
        onRefresh={() => refetch()}
        title="금일 생산 공정 모니터링"
        subtitle="FE 조립 라인"
      />

      {/* 본문: 14컬럼 × 3행 밴드 섹션 그리드 */}
      <main className="grid flex-1 auto-rows-[minmax(180px,auto)] grid-cols-[repeat(14,minmax(0,1fr))] grid-rows-[repeat(3,minmax(0,auto))] items-stretch gap-3 p-5">
        {SECTIONS.map((section, idx) => (
          <ProcessSection
            key={section.name}
            title={section.name}
            cards={cardsByName.get(section.name) || []}
            tint={PROC_TINT_COLORS[idx % PROC_TINT_COLORS.length]}
            accent={PROC_ACCENT_COLORS[idx % PROC_ACCENT_COLORS.length]}
            cols={section.cols}
            minRows={section.minRows}
            variant={section.variant}
            gridArea={section.area}
            skeleton={showSkeleton}
          />
        ))}

        <IdlePanel cards={cardsByName.get(IDLE_NAME) || []} />

        {/* 실측 목록에 없는 신규 공정명 → 자동 섹션 (하단 오버플로우 행) */}
        {unknownSections.map((name) => (
          <ProcessSection
            key={name}
            title={name}
            cards={cardsByName.get(name) || []}
            tint={IDLE_TINT}
            accent={IDLE_ACCENT}
            cols={2}
            minRows={1}
            variant="compact"
            gridArea="auto / span 4"
            skeleton={false}
          />
        ))}

        {!loading && rows.length === 0 && (
          <div className="col-[1/-1] px-5 py-10 text-center text-[16px] font-semibold text-slate-400">
            표시할 작업 데이터가 없습니다
          </div>
        )}
      </main>
    </div>
  );
}
