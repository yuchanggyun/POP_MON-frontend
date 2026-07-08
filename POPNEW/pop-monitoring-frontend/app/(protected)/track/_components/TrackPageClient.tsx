// app/(protected)/track/_components/TrackPageClient.tsx
"use client";

import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import TopBar from "./TopBar";
import TrackLayout from "./TrackLayout";
import LotListPanel from "./LotListPanel";
import LotDetailPanel from "./LotDetailPanel";
import { useTrackStore } from "@/store/track.store";
import type { LotSummary, LotDetail } from "./types";
import { fetchUnits, fetchUnitDetail } from "../_lib/api";
import {
  transformUnitToSummary,
  transformUnitDetailToLotDetail,
} from "../_lib/transform";

export default function TrackPageClient() {
  const {
    selectedLotId,
    setSelectedLotId,
    autoCycleEnabled,
    setAutoCycleEnabled,
    cycleIndex,
    setCycleOrder,
    setCycleIndex,
  } = useTrackStore();

  const [summaries, setSummaries] = useState<LotSummary[]>([]);
  const [selectedDetail, setSelectedDetail] = useState<LotDetail | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());

  // 모든 호기 데이터 로드 함수 (초기 로드 & 자동순환 시 재사용)
  const loadAllUnitsData = useCallback(async () => {
    try {
      setIsLoading(true);
      const response = await fetchUnits();

      // 초기 summary 리스트 생성 (진행률 0%)
      const initialSummaries = response.data.map(transformUnitToSummary);
      setSummaries(initialSummaries);
      setLastUpdated(new Date());

      // 각 호기의 detail을 병렬로 가져와 진행률 업데이트
      const detailPromises = response.data.map(async (unit) => {
        try {
          const detailResponse = await fetchUnitDetail({
            prodPlanSeq: unit.prodPlanSeq,
            modelSeq: unit.modelSeq,
            serialNo: unit.serialNo,
          });

          return {
            lotId: `${unit.prodPlanSeq}-${unit.modelSeq}-${unit.serialNo}`,
            detail: detailResponse.data,
          };
        } catch (error) {
          console.error(`Failed to load detail for unit ${unit.prodPlanNo}:`, error);
          return null;
        }
      });

      const detailResults = await Promise.all(detailPromises);

      // detail 정보로 진행률 업데이트
      setSummaries((prev) =>
        prev.map((summary) => {
          const result = detailResults.find((r) => r?.lotId === summary.lotId);
          if (!result?.detail) return summary;

          // steps 기반으로 진행률 계산
          const completedCount = result.detail.steps.filter(
            (s) => s.status === "COMPLETED"
          ).length;
          const progressPct =
            result.detail.steps.length > 0
              ? Math.round((completedCount / result.detail.steps.length) * 100)
              : 0;

          // status 판단
          const hasInProgress = result.detail.steps.some(
            (s) => s.status === "IN_PROGRESS"
          );
          const allCompleted = result.detail.steps.every(
            (s) => s.status === "COMPLETED"
          );
          const status = hasInProgress
            ? "IN_PROGRESS"
            : allCompleted
              ? "DONE"
              : "PENDING";

          return {
            ...summary,
            progressPct,
            status,
          };
        })
      );
    } catch (error) {
      console.error("Failed to load units:", error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // 초기 로드
  useEffect(() => {
    loadAllUnitsData();
  }, [loadAllUnitsData]);

  // 선택된 호기의 세부 작업 진행사항 조회
  useEffect(() => {
    if (!selectedLotId) {
      setSelectedDetail(null);
      return;
    }

    // 가드로 non-null 확정 — 중첩 async 클로저로 narrowing이 전파되지 않아 지역 캡처
    const lotId = selectedLotId;
    let isMounted = true;

    async function loadDetail() {
      try {
        // lotId 형식: {prodPlanSeq}-{modelSeq}-{serialNo}
        const [prodPlanSeq, modelSeq, serialNo] = lotId.split("-");

        const response = await fetchUnitDetail({
          prodPlanSeq: parseInt(prodPlanSeq, 10),
          modelSeq: parseInt(modelSeq, 10),
          serialNo,
        });

        if (!isMounted) return;

        const detail = transformUnitDetailToLotDetail(response.data);
        setSelectedDetail(detail);
      } catch (error) {
        console.error("Failed to load unit detail:", error);
        if (isMounted) {
          setSelectedDetail(null);
        }
      }
    }

    loadDetail();

    return () => {
      isMounted = false;
    };
  }, [selectedLotId]);

  const cycleOrder = useMemo(
    // 진행률 0% 초과 100% 미만인 호기만 자동 순환 대상 (진행중)
    () => summaries.filter((s) => s.progressPct > 0 && s.progressPct < 100).map((s) => s.lotId),
    [summaries]
  );

  // cycleIndex와 cycleOrder를 ref로 추적 (interval 내부에서 최신 값 참조용)
  const cycleIndexRef = useRef(cycleIndex);
  const cycleOrderRef = useRef(cycleOrder);
  useEffect(() => {
    cycleIndexRef.current = cycleIndex;
    cycleOrderRef.current = cycleOrder;
  }, [cycleIndex, cycleOrder]);

  // 초기 선택(없으면 첫번째 진행중 lot)
  useEffect(() => {
    setCycleOrder(cycleOrder);
    if (!selectedLotId && cycleOrder.length > 0) setSelectedLotId(cycleOrder[0]);
  }, [cycleOrder, selectedLotId, setSelectedLotId, setCycleOrder]);

  // 선택된 호기의 detail만 업데이트하는 함수
  const updateSelectedUnitDetail = useCallback(async (lotId: string) => {
    try {
      const [prodPlanSeq, modelSeq, serialNo] = lotId.split("-");
      const detailResponse = await fetchUnitDetail({
        prodPlanSeq: parseInt(prodPlanSeq, 10),
        modelSeq: parseInt(modelSeq, 10),
        serialNo,
      });

      // 해당 호기의 진행률만 업데이트
      setSummaries((prev) =>
        prev.map((summary) => {
          if (summary.lotId !== lotId) return summary;

          const completedCount = detailResponse.data.steps.filter(
            (s) => s.status === "COMPLETED"
          ).length;
          const progressPct =
            detailResponse.data.steps.length > 0
              ? Math.round((completedCount / detailResponse.data.steps.length) * 100)
              : 0;

          const hasInProgress = detailResponse.data.steps.some(
            (s) => s.status === "IN_PROGRESS"
          );
          const allCompleted = detailResponse.data.steps.every(
            (s) => s.status === "COMPLETED"
          );
          const status = hasInProgress
            ? "IN_PROGRESS"
            : allCompleted
              ? "DONE"
              : "PENDING";

          return {
            ...summary,
            progressPct,
            status,
          };
        })
      );
      setLastUpdated(new Date());
    } catch (error) {
      console.error(`Failed to update unit detail for ${lotId}:`, error);
    }
  }, []);

  // 자동 순환(5초) - 선택된 호기만 업데이트, 한 바퀴 순회 후 전체 리프레쉬
  useEffect(() => {
    if (!autoCycleEnabled) return;
    if (cycleOrder.length === 0) return;

    const t = window.setInterval(() => {
      const currentCycleOrder = cycleOrderRef.current;
      if (currentCycleOrder.length === 0) return;

      const currentIndex = cycleIndexRef.current;
      const next = (currentIndex + 1) % currentCycleOrder.length;
      setCycleIndex(next);
      setSelectedLotId(currentCycleOrder[next]);

      // 한 바퀴 순회 완료 시 (다음 인덱스가 0으로 돌아올 때) 전체 리프레쉬
      if (next === 0) {
        loadAllUnitsData();
      } else {
        // 선택된 호기의 detail만 업데이트
        updateSelectedUnitDetail(currentCycleOrder[next]);
      }
    }, 5000);

    return () => window.clearInterval(t);
    // cycleOrder.length를 dependency에 추가하여 데이터 로드 완료 시 interval 시작
  }, [autoCycleEnabled, cycleOrder.length, setCycleIndex, setSelectedLotId, loadAllUnitsData, updateSelectedUnitDetail]);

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
              // 수동 선택 시 자동순환 끄기(UX 안정)
              setAutoCycleEnabled(false);
              setSelectedLotId(id);
            }}
          />
        }
        right={<LotDetailPanel detail={selectedDetail} />}
      />
    </div>
  );
}
