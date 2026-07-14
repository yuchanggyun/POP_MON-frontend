// app/(protected)/monit/overview/tv/Client.tsx
// 종합 대시보드 2 v3 — 현장 TV: 사업부별 풀스크린 로테이션 (사용자 피드백 2026-07-14).
// 슬라이드 1장 = 한 라인의 핵심 지표만 크게: 진행/주간활동/납기초과/30일완성 타일
// + 납기초과 호기 명단 + 미결 공정이상 + 느린 공정 Top3. 12초 자동 순환, 60초 데이터 갱신.
// 데이터·판정은 종합 1(/monit/overview)과 동일 원천 (검증원장 2026-07-14-monit-overview-v2).

"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQueries, useQuery } from "@tanstack/react-query";
import {
  FACT_UNITS,
  completedSince,
  digestBottlenecks,
  digestUnits,
  fetchBottlenecks,
  fetchLeadTime,
  fetchProcErrorSummary,
  fetchUnits,
  isCriticalBottleneck,
  todayYmd,
  ymdOffset,
} from "../_lib/overviewApi";

const REFRESH_MS = 60_000;
const ROTATE_MS = 12_000;
/** 완성확인(ChkInfo) 적재 라인 — 미적재 라인은 완성 타일에 '집계 없음' 표기 */
const COMPLETION_TRACKED = new Set([2]);

const PANEL = "rounded-2xl border border-[#2a3a52] bg-[#152238]";
const LABEL = "text-[19px] font-bold text-[#8fa3c2]";

const fmtMd = (v: string | null | undefined): string =>
  v && /^\d{8}$/.test(v) ? `${v.slice(4, 6)}/${v.slice(6, 8)}` : "-";

function Tile({
  label,
  value,
  color,
  sub,
}: {
  label: string;
  value: string;
  color: string;
  sub: string;
}) {
  return (
    <div className={`${PANEL} flex flex-col justify-between px-6 py-4`}>
      <span className={LABEL}>{label}</span>
      <span className={`text-[64px] leading-none font-black tabular-nums ${color}`}>{value}</span>
      <span className="text-[14px] text-[#5f7396]">{sub}</span>
    </div>
  );
}

export default function OverviewTvClient() {
  const searchParams = useSearchParams();
  const apiBase = searchParams.get("apiBase");
  const today = todayYmd();
  const [slide, setSlide] = useState(0);

  useEffect(() => {
    const timer = setInterval(
      () => setSlide((s) => (s + 1) % FACT_UNITS.length),
      ROTATE_MS,
    );
    return () => clearInterval(timer);
  }, []);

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
  const bottleneckQs = useQueries({
    queries: FACT_UNITS.map((f) => ({
      queryKey: ["tvBottleneck", f.value, apiBase],
      queryFn: () => fetchBottlenecks(f.value, apiBase),
      refetchInterval: REFRESH_MS,
    })),
  });

  const line = FACT_UNITS[slide];
  const digest = digestUnits(line.value, line.label, unitQs[slide].data ?? [], today);
  const completed30 = completedSince(leadTimeQs[slide].data, ymdOffset(-30));
  const completionTracked = COMPLETION_TRACKED.has(line.value);
  const bn = digestBottlenecks(line.value, line.label, bottleneckQs[slide].data ?? []);
  const lineErrors = (procErrorQ.data?.rows ?? []).filter(
    (r) => !r.isClosed && r.factUnit === line.value,
  );
  const overdueTop = digest.overdue.slice(0, 6);
  const allDigests = FACT_UNITS.map((f, i) =>
    digestUnits(f.value, f.label, unitQs[i].data ?? [], today),
  );

  return (
    <div className="flex h-screen flex-col gap-4 bg-[#0c1524] p-5 text-white">
      {/* 헤더: 라인명 거대 + 로테이션 인디케이터 */}
      <header className="flex shrink-0 items-center gap-5">
        <h1 className="text-[52px] leading-none font-black tracking-tight text-[#4f8ef7]">
          {line.label} <span className="text-[30px] font-bold text-[#8fa3c2]">라인 현황</span>
        </h1>
        <span className="flex items-center gap-2">
          {FACT_UNITS.map((f, i) => (
            <span
              key={f.value}
              className={`rounded-full px-3 py-1 text-[15px] font-bold transition ${
                i === slide ? "bg-[#4f8ef7] text-white" : "bg-[#1e2f4a] text-[#5f7396]"
              }`}
            >
              {f.label}
            </span>
          ))}
        </span>
        <span className="ml-auto flex items-baseline gap-4">
          <span className="text-[15px] text-[#5f7396]">12초 순환 · 납기 = MPS 계획종료일</span>
          <span className="text-[26px] font-bold tabular-nums text-[#8fa3c2]">
            {new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}
          </span>
        </span>
      </header>

      {/* 핵심 지표 타일 4 (해당 라인) */}
      <div className="grid shrink-0 grid-cols-4 gap-4">
        <Tile
          label="진행 호기"
          value={String(digest.totalUnits)}
          color="text-white"
          sub="생산계획(로트) 단위"
        />
        <Tile
          label="주간 활동 호기"
          value={String(digest.active7)}
          color="text-[#3ddc84]"
          sub="최근 7일 작업활동 있음"
        />
        <Tile
          label="납기초과 호기"
          value={String(digest.overdue.length)}
          color={digest.overdue.length ? "text-[#ff6b5e]" : "text-[#3ddc84]"}
          sub={`계획종료일 경과 · 임박 ${digest.dueSoon.length}대`}
        />
        <Tile
          label="30일 완성 호기"
          value={completionTracked ? String(completed30) : "—"}
          color={completionTracked ? "text-[#3ddc84]" : "text-[#5f7396]"}
          sub={completionTracked ? "완성확인 기준" : "완성확인 미운영 라인 (집계 없음)"}
        />
      </div>

      {/* 본문: 납기초과 명단 + (미결 이상 / 느린 공정) */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 xl:grid-cols-[3fr_2fr]">
        <div className={`${PANEL} flex min-h-0 flex-col px-6 py-4`}>
          <span className={LABEL}>납기초과 호기 — 조치 우선순</span>
          <div className="flex min-h-0 flex-1 flex-col justify-center gap-2.5 overflow-hidden">
            {overdueTop.map((u) => (
              <div key={u.prodPlanSeq} className="flex items-center gap-4">
                <span className="min-w-0 flex-1 truncate text-[26px] font-bold">
                  {u.serialNo && u.serialNo !== "0000"
                    ? `${u.modelName} #${u.serialNo}`
                    : u.modelName || u.prodPlanNo}
                </span>
                <span className="shrink-0 text-[18px] text-[#5f7396]">
                  종료 {fmtMd(u.planEndDate)} · 활동 {fmtMd(u.recentWorkingDate)}
                </span>
                <span className="w-[100px] shrink-0 text-right text-[28px] font-black text-[#ff6b5e] tabular-nums">
                  D+{u.overdueDays}
                </span>
                <span className="flex w-[150px] shrink-0 items-center gap-2">
                  <span className="h-[10px] flex-1 overflow-hidden rounded-full bg-[#1e2f4a]">
                    <span
                      className="block h-full rounded-full"
                      style={{
                        width: `${Math.max(u.progressPct, 2)}%`,
                        background: u.progressPct < 50 ? "#ff6b5e" : "#ffb020",
                      }}
                    />
                  </span>
                  <span className="w-[54px] text-right text-[20px] font-bold text-[#ffb020] tabular-nums">
                    {u.progressPct}%
                  </span>
                </span>
              </div>
            ))}
            {digest.overdue.length === 0 && (
              <span className="text-[30px] font-bold text-[#3ddc84]">납기초과 호기 없음 ✓</span>
            )}
            {digest.overdue.length > 6 && (
              <span className="text-[15px] text-[#5f7396]">외 {digest.overdue.length - 6}대</span>
            )}
          </div>
        </div>

        <div className="flex min-h-0 flex-col gap-4">
          {/* 미결 공정이상 (해당 라인) */}
          <div className={`${PANEL} flex flex-1 flex-col px-6 py-4`}>
            <span className={LABEL}>
              미결 공정이상{" "}
              <span
                className={`ml-1 text-[34px] font-black tabular-nums ${
                  lineErrors.length ? "text-[#ff6b5e]" : "text-[#3ddc84]"
                }`}
              >
                {procErrorQ.isSuccess ? lineErrors.length : "-"}
              </span>
              <span className="ml-1 text-[15px] font-normal text-[#5f7396]">건</span>
            </span>
            <div className="flex flex-1 flex-col justify-center gap-1.5">
              {lineErrors.slice(0, 3).map((r) => (
                <div key={r.procStopSeq} className="flex items-baseline gap-3">
                  <span className="w-[76px] shrink-0 text-[20px] font-black text-[#ff6b5e] tabular-nums">
                    {r.agingDays != null ? `${r.agingDays}일` : "-"}
                  </span>
                  <span className="shrink-0 text-[17px] font-bold text-[#8fa3c2]">{r.stopTypeName}</span>
                  <span className="min-w-0 flex-1 truncate text-[17px] text-[#c7d4e8]">
                    {r.modelName ? `${r.modelName}${r.serialNo ? ` #${r.serialNo}` : ""}` : r.stopRemark || "-"}
                  </span>
                </div>
              ))}
              {procErrorQ.isSuccess && lineErrors.length === 0 && (
                <span className="text-[20px] text-[#3ddc84]">미결 이상 없음 ✓</span>
              )}
              {lineErrors.length > 3 && (
                <span className="text-[14px] text-[#5f7396]">외 {lineErrors.length - 3}건 (경과일 순)</span>
              )}
            </div>
          </div>

          {/* 느린 공정 Top3 (해당 라인) */}
          <div className={`${PANEL} flex flex-1 flex-col px-6 py-4`}>
            <span className={LABEL}>
              느린 공정 Top3 <span className="text-[14px] font-normal text-[#5f7396]">작업 평균 소요일 · 30일</span>
            </span>
            <div className="flex flex-1 flex-col justify-center gap-2">
              {bn.top.map((b) => (
                <div key={b.procTypeSeq} className="flex items-baseline gap-3">
                  <span className="min-w-0 flex-1 truncate text-[19px] font-bold">{b.procTypeName}</span>
                  <span
                    className={`shrink-0 text-[24px] font-black tabular-nums ${
                      isCriticalBottleneck(b) ? "text-[#ff6b5e]" : "text-[#8fa3c2]"
                    }`}
                  >
                    {b.avgWorkingDays.toFixed(1)}일
                  </span>
                </div>
              ))}
              {bn.top.length === 0 && <span className="text-[17px] text-[#5f7396]">데이터 없음</span>}
            </div>
          </div>
        </div>
      </div>

      {/* 푸터: 타 라인 납기초과 요약 (다음 슬라이드 예고) */}
      <footer className="flex shrink-0 items-center gap-6 rounded-2xl border border-[#2a3a52] bg-[#101b2e] px-6 py-3">
        {allDigests.map((d, i) => (
          <span key={d.factUnit} className={`flex items-baseline gap-2 text-[18px] ${i === slide ? "opacity-40" : ""}`}>
            <b className="text-[#8fa3c2]">{d.label}</b>
            <span className={`font-black tabular-nums ${d.overdue.length ? "text-[#ff6b5e]" : "text-[#3ddc84]"}`}>
              납기초과 {d.overdue.length}
            </span>
            <span className="text-[#5f7396]">/ 진행 {d.totalUnits}</span>
          </span>
        ))}
        <span className="ml-auto text-[14px] text-[#5f7396]">
          호기 = 생산계획(로트) · 진행률 = 완료공정/계획공정 · 데이터 60초 갱신
        </span>
      </footer>
    </div>
  );
}
