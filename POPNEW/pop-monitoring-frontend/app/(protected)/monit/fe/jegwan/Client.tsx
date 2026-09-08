// app/(protected)/monit/fe/jegwan/Client.tsx
"use client";

import { useMemo, useState } from "react";
import TopBar from "../../_shared/_components/TopBar";
import UnitDetailModal from "../../_shared/_components/UnitDetailModal";
import type { UnitDetailCell } from "../../_shared/_hooks/useUnitDetail";
import { FACT_UNIT } from "../_lib/constants";
import { useJegwanDailyQuery } from "./_hooks/useJegwanDailyQuery";
import { toDashDate, toGridStats } from "./_lib/utils";
import { formatTime } from "../_lib/utils";
import { KNOWN_ZONES, LEGEND, ZONES } from "./_lib/constants";
import type { JegwanCard } from "./_lib/types";
import ZoneSection from "./_components/ZoneSection";

const EMPTY_SUMMARY = { activeZones: 0, units: 0, workers: 0, totalHours: 0 };

/**
 * 제관 카드 → 모달 입력. 제관 daily-work 는 시작시각을 내리지 않으므로 startTime 은 빈 값.
 * 모델·호기가 구조화 필드로 오므로 파싱이 필요 없다.
 */
const toDetailCell = (card: JegwanCard): UnitDetailCell => ({
  model: card.modelName,
  serialNo: card.serialNo,
  processName: card.procName,
  startTime: "",
  workerCount: card.workerCount,
  inputHours: card.totalHours,
  workers: card.workers.map((w) => w.name),
});

type SelectedCard = { cell: UnitDetailCell; accent: string };

export default function FeJegwanDailyClient() {
  // '' = 자동(금일, 0건 시 최근 실적일 폴백) / 'YYYY-MM-DD' = 명시 조회
  const [pickedDate, setPickedDate] = useState("");
  const [selected, setSelected] = useState<SelectedCard | null>(null);

  // 모델·호기가 없는 카드는 조회할 이력이 없어 클릭 대상에서 뺀다
  const openCard = (card: JegwanCard, accent: string) => {
    if (!card.modelName || !card.serialNo) return;
    setSelected({ cell: toDetailCell(card), accent });
  };

  const { data, loading, status, error, lastUpdated, refetch } =
    useJegwanDailyQuery(pickedDate || null);

  const cards = useMemo(() => data?.cards ?? [], [data]);
  const stats = useMemo(
    () => toGridStats(data?.summary ?? EMPTY_SUMMARY),
    [data],
  );

  const cardsByZone = useMemo(() => {
    const map = new Map<string, JegwanCard[]>();
    for (const c of cards) {
      map.set(c.zone, [...(map.get(c.zone) ?? []), c]);
    }
    return map;
  }, [cards]);

  // 도면에 없는 존(자주검사/기타 제관 등)에 실적이 있으면 하단에 자동 추가
  const extraZones = useMemo(
    () => Array.from(cardsByZone.keys()).filter((z) => !KNOWN_ZONES.has(z)),
    [cardsByZone],
  );

  const displayDate = data ? toDashDate(data.date) : "";
  const selectedDate = pickedDate || displayDate;
  const showSkeleton = loading && cards.length === 0;

  return (
    <div className="flex min-h-screen flex-col bg-[radial-gradient(circle_at_top,#dbeafe_0%,#f8fafc_38%,#eef2f7_100%)] text-slate-900">
      <TopBar
        stats={stats}
        status={status}
        lastUpdated={formatTime(lastUpdated)}
        error={error}
        onRefresh={() => refetch()}
        title="금일 작업 실적 모니터링"
        subtitle="FE 제관 부문"
        selectedDate={selectedDate}
        onDateChange={setPickedDate}
      />

      {/* 상태 범례 + 자동 폴백 안내 */}
      <div className="flex flex-wrap items-center gap-2 px-7 pt-4">
        <span className="text-[13px] font-semibold text-slate-500">상태</span>
        {LEGEND.map((l) => (
          <div
            key={l.label}
            className={`flex items-center gap-2 rounded-lg border px-3 py-1 ${l.boxClassName}`}
          >
            <span
              className={`h-2.5 w-2.5 rounded-full ${l.dotClassName}`}
              aria-hidden="true"
            />
            <span className={`text-[13px] font-semibold ${l.textClassName}`}>
              {l.label}
            </span>
          </div>
        ))}
        {data?.autoFallback && (
          <span className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-1.5 text-[13px] font-bold text-amber-700">
            금일 실적 없음 → 최근 실적일 <b>{displayDate}</b> 표시중
          </span>
        )}
      </div>

      {/* 본문: 14컬럼 × 3행 제관 라인 존 그리드 */}
      <main className="grid flex-1 auto-rows-[minmax(210px,auto)] grid-cols-[repeat(14,minmax(0,1fr))] gap-3 p-5">
        {ZONES.map((zone) => (
          <ZoneSection
            key={zone.name}
            zone={zone}
            cards={cardsByZone.get(zone.name) ?? []}
            skeleton={showSkeleton && !zone.labelOnly}
            onCardClick={openCard}
          />
        ))}

        {extraZones.map((name, idx) => (
          <ZoneSection
            key={name}
            zone={{ name, area: `4 / ${1 + idx * 4} / 5 / ${5 + idx * 4}` }}
            cards={cardsByZone.get(name) ?? []}
            onCardClick={openCard}
          />
        ))}

        {!loading && cards.length === 0 && (
          <div className="col-[1/-1] px-5 py-10 text-center text-[17px] font-bold text-slate-400">
            표시할 제관 작업 실적이 없습니다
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
