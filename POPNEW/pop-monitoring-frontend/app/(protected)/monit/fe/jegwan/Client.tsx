// app/(protected)/monit/fe/jegwan/Client.tsx
"use client";

import { useMemo, useState } from "react";
import TopBar from "../../cp/_components/TopBar";
import { useJegwanDailyQuery } from "./_hooks/useJegwanDailyQuery";
import { toDashDate, toGridStats } from "./_lib/utils";
import { formatTime } from "../_lib/utils";
import { KNOWN_ZONES, LEGEND, ZONES } from "./_lib/constants";
import type { JegwanCard } from "./_lib/types";
import ZoneSection from "./_components/ZoneSection";

const EMPTY_SUMMARY = { activeZones: 0, units: 0, workers: 0, totalHours: 0 };

export default function FeJegwanDailyClient() {
  // '' = 자동(금일, 0건 시 최근 실적일 폴백) / 'YYYY-MM-DD' = 명시 조회
  const [pickedDate, setPickedDate] = useState("");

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
    <div className="flex min-h-screen flex-col bg-[#0E1626] text-slate-100">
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
      <div className="flex flex-wrap items-center gap-2 px-5 pt-4">
        {LEGEND.map((l) => (
          <span
            key={l.label}
            className="rounded-md px-2.5 py-1 text-[13px] font-extrabold text-[#10141C]"
            style={{ background: l.color }}
          >
            {l.label}
          </span>
        ))}
        {data?.autoFallback && (
          <span className="rounded-lg border-[1.5px] border-[#8A6D1F] bg-[#3A2F14] px-3.5 py-1.5 text-[13px] font-bold text-[#F2D27C]">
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
          />
        ))}

        {extraZones.map((name, idx) => (
          <ZoneSection
            key={name}
            zone={{ name, area: `4 / ${1 + idx * 4} / 5 / ${5 + idx * 4}` }}
            cards={cardsByZone.get(name) ?? []}
          />
        ))}

        {!loading && cards.length === 0 && (
          <div className="col-[1/-1] px-5 py-10 text-center text-[17px] font-bold text-[#6C7C96]">
            표시할 제관 작업 실적이 없습니다
          </div>
        )}
      </main>
    </div>
  );
}
