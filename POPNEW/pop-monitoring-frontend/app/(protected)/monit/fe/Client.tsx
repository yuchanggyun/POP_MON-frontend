// app/(protected)/monit/fe/Client.tsx
"use client";

import { useMemo, useState } from "react";
import TopBar from "../_shared/_components/TopBar";
import UnitDetailModal from "../_shared/_components/UnitDetailModal";
import type { UnitDetailCell } from "../_shared/_hooks/useUnitDetail";
import type { FeCard } from "./_lib/types";
import { FACT_UNIT } from "./_lib/constants";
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

/**
 * FE 카드 → 모달 입력. FE today-grid SP 는 시작시간을 내리지 않으므로(원본 694행에서
 * `시작시간:` 조립 라인이 주석 처리됨) startTime 은 빈 값이다.
 * workers/hours 는 표시용 문자열("2" 또는 "-")이라 숫자 변환에 실패하면 0으로 둔다.
 */
const toDetailCell = (card: FeCard): UnitDetailCell => ({
  model: card.model,
  serialNo: card.serial,
  processName: card.procName,
  startTime: "",
  workerCount: Number(card.workers) || 0,
  inputHours: Number(card.hours) || 0,
  workers: card.workerNames,
});

type SelectedCard = { cell: UnitDetailCell; accent: string };

export default function FeTodayClient() {
  const [selected, setSelected] = useState<SelectedCard | null>(null);
  const { rows, loading, status, error, lastUpdated, refetch } =
    useFeTodayQuery();

  // 호기가 없는 카드(공통/비가동 등)는 조회할 이력이 없어 클릭 대상에서 뺀다
  const openCard = (card: FeCard, accent: string) => {
    if (!card.model || !card.serial) return;
    setSelected({ cell: toDetailCell(card), accent });
  };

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
            onCardClick={(card) =>
              openCard(card, PROC_ACCENT_COLORS[idx % PROC_ACCENT_COLORS.length])
            }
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
            onCardClick={(card) => openCard(card, IDLE_ACCENT)}
          />
        ))}

        {!loading && rows.length === 0 && (
          <div className="col-[1/-1] px-5 py-10 text-center text-[16px] font-semibold text-slate-400">
            표시할 작업 데이터가 없습니다
          </div>
        )}
      </main>

      {selected && (
        <UnitDetailModal
          cell={selected.cell}
          accent={selected.accent}
          factUnit={FACT_UNIT}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
