// app/(protected)/monit/overview/Client.tsx
// 종합 대시보드 1 — 관리자용 (주간계획 (9)). 기존 API 4종 프론트 조립, 조회 전용.
// 소재: 공정이상 요약(3) · AT 납기리스크(8) · 병목 랭킹(7) · 주간 소요일 추이(7 미배치 API)
// 디자인: A안 소프트카드 (proc-error 계열). 각 카드 헤더 → 상세 화면 링크.

"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQueries, useQuery } from "@tanstack/react-query";
import {
  FACT_UNITS,
  digestBottlenecks,
  fetchAtDelivery,
  fetchBottlenecks,
  fetchProcErrorSummary,
  fetchWeeklyTrend,
  isCriticalBottleneck,
  weeklyTotals,
} from "./_lib/overviewApi";

const CARD_CLS =
  "rounded-xl border border-[#e9edf3] bg-white shadow-[0_2px_10px_rgba(20,40,80,0.05)]";
const CARD_HD_CLS =
  "flex items-center gap-2 border-b border-[#f0f3f7] px-3.5 py-2.5";
const CARD_TITLE_CLS = "text-[12.5px] font-extrabold text-[#26324a]";
const LINK_CLS =
  "ml-auto rounded border border-[#dbe2ec] px-2 py-0.5 text-[11px] font-bold text-[#2456c7] hover:bg-[#f2f7fc]";
const ROW_CLS = "flex items-center gap-2 px-3.5 py-1";
const NAME_CLS =
  "w-[130px] shrink-0 truncate text-[11.5px] font-semibold text-[#44546b]";
const CNT_CLS =
  "w-[40px] shrink-0 text-right text-[11.5px] font-extrabold text-[#26324a]";

function HBar({ pct, color }: { pct: number; color: string }) {
  return (
    <span className="h-[8px] flex-1 overflow-hidden rounded-full bg-[#f0f3f7]">
      <span
        className="block h-full rounded-full"
        style={{ width: `${Math.max(pct, 2)}%`, background: color }}
      />
    </span>
  );
}

function Kpi({
  label,
  value,
  sub,
  tone,
  href,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "red" | "amber" | "green";
  href: string;
}) {
  const color =
    tone === "red"
      ? "text-[#c0392b]"
      : tone === "amber"
        ? "text-[#c96a10]"
        : tone === "green"
          ? "text-[#1f8a3b]"
          : "text-[#1b2942]";
  return (
    <Link
      href={href}
      className={`${CARD_CLS} flex min-w-[150px] flex-1 flex-col gap-0.5 px-4 py-2.5 transition hover:border-[#b9c8e2]`}
    >
      <span className="text-[11px] font-bold text-[#98a3b3]">{label}</span>
      <span className={`text-[22px] font-extrabold leading-tight ${color}`}>
        {value}
      </span>
      {sub ? <span className="text-[10.5px] text-[#98a3b3]">{sub}</span> : null}
    </Link>
  );
}

export default function OverviewClient() {
  const searchParams = useSearchParams();
  const apiBase = searchParams.get("apiBase");
  const [trendFactUnit, setTrendFactUnit] = useState(2);

  const procErrorQ = useQuery({
    queryKey: ["ovProcError", apiBase],
    queryFn: () => fetchProcErrorSummary(apiBase),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const atQ = useQuery({
    queryKey: ["ovAtDelivery", apiBase],
    queryFn: () => fetchAtDelivery(apiBase),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const bottleneckQs = useQueries({
    queries: FACT_UNITS.map((f) => ({
      queryKey: ["ovBottleneck", f.value, apiBase],
      queryFn: () => fetchBottlenecks(f.value, apiBase),
      staleTime: 60_000,
      refetchOnWindowFocus: false,
    })),
  });
  const trendQ = useQuery({
    queryKey: ["ovTrend", trendFactUnit, apiBase],
    queryFn: () => fetchWeeklyTrend(trendFactUnit, apiBase),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const pe = procErrorQ.data;
  const delivery = atQ.data?.delivery;
  const digests = FACT_UNITS.map((f, i) =>
    digestBottlenecks(f.value, f.label, bottleneckQs[i].data ?? []),
  );
  const criticalTotal = digests.reduce((s, d) => s + d.criticalCount, 0);
  const completedTotal = digests.reduce((s, d) => s + d.completed, 0);
  const weeks = weeklyTotals(trendQ.data ?? []).slice(-10);
  const weekMax = Math.max(1, ...weeks.map((w) => w.completed));
  const anyLoading =
    procErrorQ.isFetching || atQ.isFetching || trendQ.isFetching;

  return (
    <div className="flex min-h-screen flex-col gap-2.5 bg-[#F5F7FA] p-2.5">
      <header className="flex shrink-0 items-center gap-3 rounded-xl border border-[#e9edf3] bg-white px-4 py-3 shadow-[0_2px_10px_rgba(20,40,80,0.05)]">
        <span className="h-5 w-1 rounded bg-gradient-to-b from-[#3b82f6] to-[#2456c7]" />
        <h1 className="text-[15px] font-extrabold text-[#1b2942]">
          공정 모니터링 종합 현황
        </h1>
        <span className="text-[11px] text-[#98a3b3]">
          최근 30일 기준 · 카드 클릭 → 상세 화면
        </span>
        <span className="ml-auto flex items-center gap-2 text-[11px] text-[#98a3b3]">
          <Link href="/monit/overview/tv" className={LINK_CLS.replace("ml-auto ", "")}>
            TV 모드
          </Link>
          {anyLoading ? "갱신 중…" : ""}
        </span>
      </header>

      {/* KPI 스트립 */}
      <div className="flex shrink-0 flex-wrap gap-2.5">
        <Kpi
          label="미결 공정이상"
          value={String(pe?.summary.open ?? "-")}
          sub={pe?.summary.maxAgingDays != null ? `최장 ${pe.summary.maxAgingDays}일 경과` : undefined}
          tone="red"
          href="/pop/proc-error"
        />
        <Kpi
          label="AT 납기 지연위험"
          value={delivery ? String(delivery.riskCounts.risk) : "-"}
          sub={delivery ? `주의 ${delivery.riskCounts.warn} · 정상 ${delivery.riskCounts.ok}` : "규칙 v1 · 기준선 18일"}
          tone="red"
          href="/monit/at/plans"
        />
        <Kpi
          label="병목 심각 공정"
          value={String(criticalTotal)}
          sub="평균 7일+ 또는 대기 3건+ (3사업부)"
          tone={criticalTotal > 0 ? "amber" : "green"}
          href="/pop/speed"
        />
        <Kpi
          label="30일 종료 작업"
          value={String(completedTotal)}
          sub="자동종료+작업완료 (3사업부)"
          tone="green"
          href="/pop/speed"
        />
      </div>

      {/* 사업부별 요약 */}
      <div className="grid shrink-0 grid-cols-1 gap-2.5 lg:grid-cols-3">
        {digests.map((d, i) => (
          <section key={d.factUnit} className={CARD_CLS}>
            <div className={CARD_HD_CLS}>
              <h2 className={CARD_TITLE_CLS}>{d.label} 라인</h2>
              <span className="text-[11px] text-[#98a3b3]">
                진행 <b className="text-[#1f8a3b]">{d.inProgress}</b> · 대기·중단{" "}
                <b className="text-[#c96a10]">{d.waiting}</b> · 완료{" "}
                <b>{d.completed}</b>
              </span>
              <Link href="/pop/speed" className={LINK_CLS}>
                상세
              </Link>
            </div>
            <div className="py-1.5">
              {bottleneckQs[i].isError ? (
                <p className="px-3.5 py-2 text-[11.5px] text-[#c0392b]">조회 실패</p>
              ) : d.top.length === 0 ? (
                <p className="px-3.5 py-2 text-[11.5px] text-[#98a3b3]">
                  {bottleneckQs[i].isFetching ? "불러오는 중…" : "데이터 없음"}
                </p>
              ) : (
                d.top.map((b) => (
                  <div key={b.procTypeSeq} className={ROW_CLS}>
                    <span className={NAME_CLS} title={b.procTypeName}>
                      {b.procTypeName}
                    </span>
                    <HBar
                      pct={(b.avgWorkingDays / Math.max(1, d.top[0].avgWorkingDays)) * 100}
                      color={isCriticalBottleneck(b) ? "#c0392b" : "#2a63d6"}
                    />
                    <span className={CNT_CLS}>{b.avgWorkingDays.toFixed(1)}일</span>
                  </div>
                ))
              )}
            </div>
          </section>
        ))}
      </div>

      {/* 하단: 주간 추이 + 공정이상 요약 */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 xl:grid-cols-2">
        <section className={`${CARD_CLS} flex flex-col`}>
          <div className={CARD_HD_CLS}>
            <h2 className={CARD_TITLE_CLS}>주간 완료량 · 평균 소요일</h2>
            <span className="flex rounded-lg bg-[#eef2f8] p-0.5">
              {FACT_UNITS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setTrendFactUnit(f.value)}
                  className={`rounded-md px-2.5 py-1 text-[11.5px] transition ${
                    f.value === trendFactUnit
                      ? "bg-white font-extrabold text-[#2456c7] shadow-[0_1px_3px_rgba(20,40,80,0.1)]"
                      : "font-semibold text-[#5a6b82]"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </span>
            <span className="ml-auto text-[11px] text-[#98a3b3]">최근 3개월 · 종료 작업 기준</span>
          </div>
          <div className="flex flex-1 items-end gap-1.5 px-3.5 py-2">
            {weeks.map((w) => (
              <div key={w.weekKey} className="flex min-w-0 flex-1 flex-col items-center gap-0.5">
                <span className="text-[10px] font-extrabold text-[#26324a]">{w.completed}</span>
                <span
                  className="w-full rounded-t bg-gradient-to-b from-[#3b82f6] to-[#2a63d6]"
                  style={{ height: `${Math.max((w.completed / weekMax) * 90, 3)}px` }}
                  title={`평균 소요 ${w.avgDays}일`}
                />
                <span className="truncate text-[9px] text-[#98a3b3]">{w.weekKey.slice(5)}</span>
                <span className="text-[9.5px] font-bold text-[#c96a10]">{w.avgDays}d</span>
              </div>
            ))}
            {weeks.length === 0 && (
              <p className="px-1 py-4 text-[11.5px] text-[#98a3b3]">
                {trendQ.isFetching ? "불러오는 중…" : "완료 데이터 없음"}
              </p>
            )}
          </div>
        </section>

        <section className={`${CARD_CLS} flex flex-col`}>
          <div className={CARD_HD_CLS}>
            <h2 className={CARD_TITLE_CLS}>공정이상 요약</h2>
            <span className="text-[11px] text-[#98a3b3]">
              접수기록 {pe?.summary.receivedCnt ?? "-"} · 최종 발생 {pe?.summary.lastStopDate ?? "-"}
            </span>
            <Link href="/pop/proc-error" className={LINK_CLS}>
              상세
            </Link>
          </div>
          <div className="grid flex-1 grid-cols-2 gap-1 py-1.5">
            <div>
              <p className="px-3.5 pb-0.5 text-[10.5px] font-bold text-[#98a3b3]">유형별 (미결)</p>
              {(pe?.byStopType ?? []).map((s) => (
                <div key={s.stopType} className={ROW_CLS}>
                  <span className={NAME_CLS}>{s.name}</span>
                  <HBar pct={(s.openCnt / Math.max(1, pe?.summary.open ?? 1)) * 100} color="#e0592e" />
                  <span className={CNT_CLS}>{s.openCnt}</span>
                </div>
              ))}
              <p className="mt-1 px-3.5 pb-0.5 text-[10.5px] font-bold text-[#98a3b3]">경과일수</p>
              {(pe?.aging ?? []).map((a) => (
                <div key={a.bucket} className={ROW_CLS}>
                  <span className={NAME_CLS}>{a.bucket}</span>
                  <HBar pct={(a.cnt / Math.max(1, pe?.summary.open ?? 1)) * 100} color="#c0392b" />
                  <span className={CNT_CLS}>{a.cnt}</span>
                </div>
              ))}
            </div>
            <div>
              <p className="px-3.5 pb-0.5 text-[10.5px] font-bold text-[#98a3b3]">부서별 미결 Top</p>
              {(pe?.byDept ?? []).slice(0, 8).map((d) => (
                <div key={d.deptSeq} className={ROW_CLS}>
                  <span className={NAME_CLS}>{d.deptName || `부서 ${d.deptSeq}`}</span>
                  <HBar
                    pct={(d.openCnt / Math.max(1, pe?.byDept?.[0]?.openCnt ?? 1)) * 100}
                    color="#c0392b"
                  />
                  <span className={CNT_CLS}>{d.openCnt}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
