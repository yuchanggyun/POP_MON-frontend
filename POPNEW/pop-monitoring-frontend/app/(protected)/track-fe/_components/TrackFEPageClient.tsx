// app/(protected)/track-fe/_components/TrackFEPageClient.tsx
"use client";

import { useEffect, useMemo, useState } from "react";

import TopBar from "@/app/(protected)/track/_components/TopBar";
import TrackLayout from "@/app/(protected)/track/_components/TrackLayout";
import LotListPanel from "@/app/(protected)/track/_components/LotListPanel";

import { useTrackStore } from "@/store/track.store";
import type { LotSummary } from "@/app/(protected)/track/_components/types";
import LotDetailPanelFE from "./LotDetailPanelFE";
import { MOCK_FE_DETAILS, MOCK_FE_SUMMARIES } from "./mock";

export default function TrackFEPageClient() {
  const {
    selectedLotId,
    setSelectedLotId,
    autoCycleEnabled,
    setAutoCycleEnabled,
    cycleIndex,
    setCycleOrder,
    setCycleIndex,
  } = useTrackStore();

  const [lastUpdated] = useState<Date>(new Date());

  const summaries: LotSummary[] = MOCK_FE_SUMMARIES;

  const cycleOrder = useMemo(
    () => summaries.filter((s) => s.status === "IN_PROGRESS").map((s) => s.lotId),
    [summaries]
  );

  const selectedDetail = selectedLotId ? (MOCK_FE_DETAILS[selectedLotId] ?? null) : null;

  useEffect(() => {
    setCycleOrder(cycleOrder);
    if (!selectedLotId && cycleOrder.length > 0) setSelectedLotId(cycleOrder[0]);
  }, [cycleOrder, selectedLotId, setSelectedLotId, setCycleOrder]);

  useEffect(() => {
    if (!autoCycleEnabled) return;
    if (cycleOrder.length === 0) return;

    const t = window.setInterval(() => {
      const next = (cycleIndex + 1) % cycleOrder.length;
      setCycleIndex(next);
      setSelectedLotId(cycleOrder[next]);
    }, 5000);

    return () => window.clearInterval(t);
  }, [autoCycleEnabled, cycleOrder, cycleIndex, setCycleIndex, setSelectedLotId]);

  return (
    <div className="h-dvh bg-slate-100">
      <TopBar
        inProgressCount={cycleOrder.length}
        autoCycleEnabled={autoCycleEnabled}
        cycleIndex={cycleIndex}
        cycleTotal={cycleOrder.length}
        onToggleAutoCycle={() => setAutoCycleEnabled(!autoCycleEnabled)}
        lastUpdated={lastUpdated}
      />

      <TrackLayout
        left={
          <LotListPanel
            items={summaries}
            selectedLotId={selectedLotId}
            onSelect={(id) => {
              setAutoCycleEnabled(false);
              setSelectedLotId(id);
            }}
          />
        }
        right={<LotDetailPanelFE detail={selectedDetail} />}
      />
    </div>
  );
}
