// app/(protected)/monit/overview/tv/Client.tsx
// 종합 대시보드 2 v2 — 현장 TV (주간계획 (10)). 호기 단위 헤드라인 + 납기초과 호기 명단.
// 60s 자동 갱신, 상호작용 없음. 판정·데이터는 종합 1(/monit/overview)과 동일 원천.

"use client";

import { useSearchParams } from "next/navigation";
import { useQueries, useQuery } from "@tanstack/react-query";
import {
  FACT_UNITS,
  completedSince,
  digestUnits,
  fetchLeadTime,
  fetchProcErrorSummary,
  fetchUnits,
  todayYmd,
  ymdOffset,
} from "../_lib/overviewApi";

const REFRESH_MS = 60_000;
const TILE_CLS =
  "flex flex-col justify-between rounded-2xl border border-[#2a3a52] bg-[#152238] px-6 py-5";
const TILE_LABEL = "text-[20px] font-bold text-[#8fa3c2]";
const TILE_SUB = "text-[15px] text-[#5f7396]";

const fmtMd = (v: string | null | undefined): string =>
  v && /^\d{8}$/.test(v) ? `${v.slice(4, 6)}/${v.slice(6, 8)}` : "-";

export default function OverviewTvClient() {
  const searchParams = useSearchParams();
  const apiBase = searchParams.get("apiBase");
  const today = todayYmd();

  const procErrorQ = useQuery({
    queryKey: ["tvProcError", apiBase],
    queryFn: () => fetchProcErrorSummary(apiBase),
    refetchInterval: REFRESH_MS,
  });
  const unitQs = useQueries({
    queries: FACT_UNITS.map((f) => ({
      queryKey: ["tvUnits", f.value, apiBase],
      queryFn: () => fetchUnits(f.value, apiBase),
      refetchInterval: REFRESH_MS,
    })),
  });
  const leadTimeQs = useQueries({
    queries: FACT_UNITS.map((f) => ({
      queryKey: ["tvLeadTime", f.value, apiBase],
      queryFn: () => fetchLeadTime(f.value, apiBase),
      refetchInterval: 5 * REFRESH_MS,
    })),
  });

  const pe = procErrorQ.data;
  const digests = FACT_UNITS.map((f, i) =>
    digestUnits(f.value, f.label, unitQs[i].data ?? [], today),
  );
  const from30 = ymdOffset(-30);
  const completed30 = FACT_UNITS.map((_, i) =>
    completedSince(leadTimeQs[i].data, from30),
  );
  const overdueAll = digests
    .flatMap((d) => d.overdue)
    .sort((a, b) => b.overdueDays - a.overdueDays || a.progressPct - b.progressPct);
  const dueSoonTotal = digests.reduce((s, d) => s + d.dueSoon.length, 0);

  return (
    <div className="flex h-screen flex-col gap-4 bg-[#0c1524] p-5 text-white">
      <header className="flex shrink-0 items-baseline gap-4">
        <h1 className="text-[34px] font-black tracking-tight">공정 모니터링 종합</h1>
        <span className="text-[17px] text-[#5f7396]">
          납기 = MPS 계획종료일 기준 · 60초 갱신
        </span>
        <span className="ml-auto text-[18px] tabular-nums text-[#8fa3c2]">
          {new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}
        </span>
      </header>

      <div className="grid shrink-0 grid-cols-2 gap-4 xl:grid-cols-4">
        <div className={TILE_CLS}>
          <span className={TILE_LABEL}>납기초과 호기</span>
          <span className="text-[72px] leading-none font-black text-[#ff6b5e] tabular-nums">
            {overdueAll.length}
          </span>
          <span className={TILE_SUB}>
            CPT {digests[0].overdue.length} · 특장 {digests[1].overdue.length} · AT {digests[2].overdue.length}
          </span>
        </div>
        <div className={TILE_CLS}>
          <span className={TILE_LABEL}>납기임박 (7일)</span>
          <span className="text-[72px] leading-none font-black text-[#ffb020] tabular-nums">
            {dueSoonTotal}
          </span>
          <span className={TILE_SUB}>이번 주 계획종료 도래</span>
        </div>
        <div className={TILE_CLS}>
          <span className={TILE_LABEL}>미결 공정이상</span>
          <span className="text-[72px] leading-none font-black text-[#ff6b5e] tabular-nums">
            {pe?.summary.open ?? "-"}
          </span>
          <span className={TILE_SUB}>최장 {pe?.summary.maxAgingDays ?? "-"}일 방치</span>
        </div>
        <div className={TILE_CLS}>
          <span className={TILE_LABEL}>30일 완성 호기</span>
          <span className="text-[72px] leading-none font-black text-[#3ddc84] tabular-nums">
            {completed30.reduce((a, b) => a + b, 0)}
          </span>
          <span className={TILE_SUB}>완성확인 기준 (특장·AT 미적재)</span>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 xl:grid-cols-[3fr_2fr]">
        {/* 납기초과 호기 명단 */}
        <div className={`${TILE_CLS} min-h-0`}>
          <span className={TILE_LABEL}>납기초과 호기 — 조치 우선순</span>
          <div className="flex min-h-0 flex-1 flex-col justify-center gap-2 overflow-hidden">
            {overdueAll.slice(0, 7).map((u) => (
              <div key={`${u.line}-${u.prodPlanSeq}`} className="flex items-center gap-3">
                <span className="w-[64px] shrink-0 rounded bg-[#1e2f4a] px-2 py-1 text-center text-[16px] font-bold text-[#8fa3c2]">
                  {u.line}
                </span>
                <span className="min-w-0 flex-1 truncate text-[22px] font-bold">
                  {u.serialNo && u.serialNo !== "0000" ? `${u.modelName} #${u.serialNo}` : u.modelName}
                </span>
                <span className="shrink-0 text-[18px] text-[#5f7396]">
                  종료 {fmtMd(u.planEndDate)}
                </span>
                <span className="w-[86px] shrink-0 text-right text-[24px] font-black text-[#ff6b5e] tabular-nums">
                  D+{u.overdueDays}
                </span>
                <span className="w-[70px] shrink-0 text-right text-[20px] font-bold text-[#ffb020] tabular-nums">
                  {u.progressPct}%
                </span>
              </div>
            ))}
            {overdueAll.length === 0 && (
              <span className="text-[24px] text-[#3ddc84]">납기초과 호기 없음</span>
            )}
            {overdueAll.length > 7 && (
              <span className="text-[15px] text-[#5f7396]">외 {overdueAll.length - 7}대</span>
            )}
          </div>
        </div>

        {/* 라인 활동성 */}
        <div className={`${TILE_CLS} min-h-0`}>
          <span className={TILE_LABEL}>라인 활동성 (호기)</span>
          <div className="flex flex-1 flex-col justify-center gap-4">
            {digests.map((d) => (
              <div key={d.factUnit} className="flex items-center gap-4">
                <span className="w-[80px] text-[24px] font-extrabold">{d.label}</span>
                <span className="text-[20px] tabular-nums">
                  <b className="text-white">{d.totalUnits}</b>
                  <span className="text-[#5f7396]"> 진행 · </span>
                  <b className="text-[#3ddc84]">{d.active7}</b>
                  <span className="text-[#5f7396]"> 주간활동 · </span>
                  <b className={d.overdue.length ? "text-[#ff6b5e]" : "text-[#8fa3c2]"}>
                    {d.overdue.length}
                  </b>
                  <span className="text-[#5f7396]"> 납기초과</span>
                </span>
              </div>
            ))}
            <span className="text-[14px] text-[#5f7396]">
              호기 = 생산계획(로트) · 진행률 = 완료공정/계획공정
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
