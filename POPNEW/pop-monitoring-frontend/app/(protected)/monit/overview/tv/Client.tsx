// app/(protected)/monit/overview/tv/Client.tsx
// 종합 대시보드 2 — 현장 TV용 (주간계획 (10)). 60s 자동 갱신, 원거리 가독 대형 타일.
// 종합 1(/monit/overview)과 동일 데이터 원천 — 상호작용 없음, 표시만.

"use client";

import { useSearchParams } from "next/navigation";
import { useQueries, useQuery } from "@tanstack/react-query";
import {
  FACT_UNITS,
  digestBottlenecks,
  fetchAtDelivery,
  fetchBottlenecks,
  fetchProcErrorSummary,
  isCriticalBottleneck,
} from "../_lib/overviewApi";

const REFRESH_MS = 60_000;
const TILE_CLS =
  "flex flex-col justify-between rounded-2xl border border-[#2a3a52] bg-[#152238] px-6 py-5";
const TILE_LABEL = "text-[20px] font-bold text-[#8fa3c2]";
const TILE_SUB = "text-[16px] text-[#5f7396]";

export default function OverviewTvClient() {
  const searchParams = useSearchParams();
  const apiBase = searchParams.get("apiBase");

  const procErrorQ = useQuery({
    queryKey: ["tvProcError", apiBase],
    queryFn: () => fetchProcErrorSummary(apiBase),
    refetchInterval: REFRESH_MS,
  });
  const atQ = useQuery({
    queryKey: ["tvAtDelivery", apiBase],
    queryFn: () => fetchAtDelivery(apiBase),
    refetchInterval: REFRESH_MS,
  });
  const bottleneckQs = useQueries({
    queries: FACT_UNITS.map((f) => ({
      queryKey: ["tvBottleneck", f.value, apiBase],
      queryFn: () => fetchBottlenecks(f.value, apiBase),
      refetchInterval: REFRESH_MS,
    })),
  });

  const pe = procErrorQ.data;
  const delivery = atQ.data?.delivery;
  const digests = FACT_UNITS.map((f, i) =>
    digestBottlenecks(f.value, f.label, bottleneckQs[i].data ?? []),
  );
  const criticalTop = digests
    .flatMap((d) => d.top.filter(isCriticalBottleneck).map((b) => ({ line: d.label, ...b })))
    .sort((a, b) => b.avgWorkingDays - a.avgWorkingDays)
    .slice(0, 5);

  return (
    <div className="flex h-screen flex-col gap-4 bg-[#0c1524] p-5 text-white">
      <header className="flex shrink-0 items-baseline gap-4">
        <h1 className="text-[34px] font-black tracking-tight">공정 모니터링 종합</h1>
        <span className="text-[18px] text-[#5f7396]">최근 30일 · 60초 자동 갱신</span>
        <span className="ml-auto text-[18px] tabular-nums text-[#8fa3c2]">
          {new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}
        </span>
      </header>

      <div className="grid shrink-0 grid-cols-2 gap-4 xl:grid-cols-4">
        <div className={TILE_CLS}>
          <span className={TILE_LABEL}>미결 공정이상</span>
          <span className="text-[72px] leading-none font-black text-[#ff6b5e] tabular-nums">
            {pe?.summary.open ?? "-"}
          </span>
          <span className={TILE_SUB}>
            최장 {pe?.summary.maxAgingDays ?? "-"}일 경과 · 접수 {pe?.summary.receivedCnt ?? "-"}
          </span>
        </div>
        <div className={TILE_CLS}>
          <span className={TILE_LABEL}>AT 납기 지연위험</span>
          <span className="text-[72px] leading-none font-black text-[#ff6b5e] tabular-nums">
            {delivery?.riskCounts.risk ?? "-"}
          </span>
          <span className={TILE_SUB}>
            주의 {delivery?.riskCounts.warn ?? "-"} · 정상 {delivery?.riskCounts.ok ?? "-"}
          </span>
        </div>
        <div className={TILE_CLS}>
          <span className={TILE_LABEL}>병목 심각 공정</span>
          <span className="text-[72px] leading-none font-black text-[#ffb020] tabular-nums">
            {digests.reduce((s, d) => s + d.criticalCount, 0)}
          </span>
          <span className={TILE_SUB}>평균 7일+ 또는 대기 3건+</span>
        </div>
        <div className={TILE_CLS}>
          <span className={TILE_LABEL}>30일 종료 작업</span>
          <span className="text-[72px] leading-none font-black text-[#3ddc84] tabular-nums">
            {digests.reduce((s, d) => s + d.completed, 0)}
          </span>
          <span className={TILE_SUB}>3사업부 합계</span>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 xl:grid-cols-2">
        {/* 사업부 라인 상태 */}
        <div className={`${TILE_CLS} min-h-0`}>
          <span className={TILE_LABEL}>사업부 라인 상태</span>
          <div className="flex flex-1 flex-col justify-center gap-3">
            {digests.map((d) => (
              <div key={d.factUnit} className="flex items-center gap-4">
                <span className="w-[90px] text-[26px] font-extrabold">{d.label}</span>
                <span className="text-[22px] tabular-nums">
                  <b className="text-[#3ddc84]">{d.inProgress}</b>
                  <span className="text-[#5f7396]"> 진행 · </span>
                  <b className="text-[#ffb020]">{d.waiting}</b>
                  <span className="text-[#5f7396]"> 대기·중단 · </span>
                  <b className="text-[#8fa3c2]">{d.completed}</b>
                  <span className="text-[#5f7396]"> 완료</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* 병목 심각 Top */}
        <div className={`${TILE_CLS} min-h-0`}>
          <span className={TILE_LABEL}>병목 심각 Top</span>
          <div className="flex flex-1 flex-col justify-center gap-2.5">
            {criticalTop.length === 0 ? (
              <span className="text-[24px] text-[#3ddc84]">심각 병목 없음</span>
            ) : (
              criticalTop.map((b) => (
                <div key={`${b.line}-${b.procTypeSeq}`} className="flex items-baseline gap-3">
                  <span className="w-[70px] shrink-0 text-[18px] font-bold text-[#8fa3c2]">{b.line}</span>
                  <span className="min-w-0 flex-1 truncate text-[22px] font-bold">{b.procTypeName}</span>
                  <span className="shrink-0 text-[26px] font-black text-[#ff6b5e] tabular-nums">
                    {b.avgWorkingDays.toFixed(1)}일
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
