// app/(protected)/monit/overview/Client.tsx
// 종합 대시보드 1 v2 — 의사결정 중심 (주간계획 (9), 2026-07-14 사용자 피드백 반영).
// 헤드라인 = 호기(생산계획 로트) 단위: 납기초과·임박(MPS 계획종료일 기준 사실 판정)·완성 실적.
// 액션 큐 = 이름 있는 Top 목록 (무엇부터 처리할지). 전 카드 단위 라벨 + 하단 정의 각주.
// 검증: docs/superpowers/specs/2026-07-14-monit-overview-v2-verification.md (전 수치 DB 교차검증)

"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQueries, useQuery } from "@tanstack/react-query";
import {
  FACT_UNITS,
  digestBottlenecks,
  digestUnits,
  fetchBottlenecks,
  fetchCompletedLots,
  fetchProcErrorSummary,
  fetchUnits,
  fetchWeeklyTrend,
  isCriticalBottleneck,
  todayYmd,
  weeklyTotals,
  type OverdueUnit,
} from "./_lib/overviewApi";

const CARD_CLS =
  "rounded-xl border border-[#e9edf3] bg-white shadow-[0_2px_10px_rgba(20,40,80,0.05)]";
const CARD_HD_CLS =
  "flex items-center gap-2 border-b border-[#f0f3f7] px-3.5 py-2.5";
const CARD_TITLE_CLS = "text-[12.5px] font-extrabold text-[#26324a]";
const LINK_CLS =
  "rounded border border-[#dbe2ec] px-2 py-0.5 text-[11px] font-bold text-[#2456c7] hover:bg-[#f2f7fc]";
const UNIT_TAG =
  "rounded bg-[#eef2f8] px-1 py-0.5 text-[9.5px] font-bold text-[#8a99ab]";

function HBar({ pct, color }: { pct: number; color: string }) {
  return (
    <span className="h-[8px] flex-1 overflow-hidden rounded-full bg-[#f0f3f7]">
      <span
        className="block h-full rounded-full"
        style={{ width: `${Math.min(Math.max(pct, 2), 100)}%`, background: color }}
      />
    </span>
  );
}

function Kpi({
  label,
  unit,
  value,
  sub,
  tone,
  href,
}: {
  label: string;
  unit: string;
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
      className={`${CARD_CLS} flex min-w-[160px] flex-1 flex-col gap-0.5 px-4 py-2.5 transition hover:border-[#b9c8e2]`}
    >
      <span className="flex items-center gap-1.5 text-[11px] font-bold text-[#98a3b3]">
        {label} <span className={UNIT_TAG}>{unit}</span>
      </span>
      <span className={`text-[24px] font-extrabold leading-tight ${color}`}>{value}</span>
      {sub ? <span className="text-[10.5px] text-[#98a3b3]">{sub}</span> : null}
    </Link>
  );
}

const fmtYmd = (v: string | null | undefined): string =>
  v && /^\d{8}$/.test(v) ? `${v.slice(2, 4)}.${v.slice(4, 6)}.${v.slice(6, 8)}` : "-";

/** 액션큐 행: 납기초과 호기 */
function OverdueRow({ u }: { u: OverdueUnit }) {
  const idTxt =
    u.serialNo && u.serialNo !== "0000" ? `${u.modelName} #${u.serialNo}` : u.modelName;
  return (
    <div className="flex items-center gap-2 border-b border-[#f4f6fa] px-3.5 py-1.5">
      <span className="w-[38px] shrink-0 rounded bg-[#eef2f8] px-1 py-0.5 text-center text-[10.5px] font-bold text-[#44546b]">
        {u.line}
      </span>
      <span className="w-[150px] shrink-0 truncate text-[12px] font-bold text-[#26324a]" title={u.prodPlanNo}>
        {idTxt}
      </span>
      <span className="w-[104px] shrink-0 text-[10.5px] text-[#98a3b3]">
        종료계획 {fmtYmd(u.planEndDate)}
      </span>
      <span className="w-[52px] shrink-0 rounded-full bg-[#fdecea] px-1.5 py-0.5 text-center text-[10.5px] font-bold text-[#c0392b]">
        D+{u.overdueDays}
      </span>
      <HBar pct={u.progressPct} color={u.progressPct < 50 ? "#c0392b" : "#c96a10"} />
      <span className="w-[64px] shrink-0 text-right text-[11px] font-bold text-[#44546b]">
        {u.doneProcs}/{u.totalProcs}공정
      </span>
      <span className="w-[76px] shrink-0 text-right text-[10.5px] text-[#98a3b3]">
        활동 {fmtYmd(u.recentWorkingDate)}
      </span>
    </div>
  );
}

export default function OverviewClient() {
  const searchParams = useSearchParams();
  const apiBase = searchParams.get("apiBase");
  const [trendFactUnit, setTrendFactUnit] = useState(2);
  const today = todayYmd();

  const procErrorQ = useQuery({
    queryKey: ["ovProcError", apiBase],
    queryFn: () => fetchProcErrorSummary(apiBase),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const unitQs = useQueries({
    queries: FACT_UNITS.map((f) => ({
      queryKey: ["ovUnits", f.value, apiBase],
      queryFn: () => fetchUnits(f.value, apiBase),
      staleTime: 60_000,
      refetchOnWindowFocus: false,
    })),
  });
  const completedQs = useQueries({
    queries: FACT_UNITS.map((f) => ({
      queryKey: ["ovCompleted", f.value, apiBase],
      queryFn: () => fetchCompletedLots(f.value, apiBase),
      staleTime: 300_000,
      refetchOnWindowFocus: false,
    })),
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
  const unitDigests = FACT_UNITS.map((f, i) =>
    digestUnits(f.value, f.label, unitQs[i].data ?? [], today),
  );
  const bnDigests = FACT_UNITS.map((f, i) =>
    digestBottlenecks(f.value, f.label, bottleneckQs[i].data ?? []),
  );
  const completed30 = FACT_UNITS.map((_, i) => completedQs[i].data?.total ?? 0);

  const overdueAll = unitDigests
    .flatMap((d) => d.overdue)
    .sort((a, b) => b.overdueDays - a.overdueDays || a.progressPct - b.progressPct);
  const dueSoonTotal = unitDigests.reduce((s, d) => s + d.dueSoon.length, 0);
  // 지연 위험(예측) — 출하예정(공정계획) 대비 남은 표준공수 부족 호기. CPT·특장만(AT는 전용화면 규칙)
  const riskCounts = [0, 1].map(
    (i) => (unitQs[i].data ?? []).filter((u) => u.risk === "위험" && u.progressPct < 100).length,
  );
  const riskTotal = riskCounts[0] + riskCounts[1];
  const criticalTotal = bnDigests.reduce((s, d) => s + d.criticalCount, 0);
  const openErrorRows = (pe?.rows ?? [])
    .filter((r) => !r.isClosed)
    .sort((a, b) => (b.agingDays ?? 0) - (a.agingDays ?? 0));
  const weeks = weeklyTotals(trendQ.data ?? []).slice(-10);
  const weekMax = Math.max(1, ...weeks.map((w) => w.completed));

  return (
    <div className="flex min-h-screen flex-col gap-2.5 bg-[#F5F7FA] p-2.5">
      <header className="flex shrink-0 items-center gap-3 rounded-xl border border-[#e9edf3] bg-white px-4 py-3 shadow-[0_2px_10px_rgba(20,40,80,0.05)]">
        <span className="h-5 w-1 rounded bg-gradient-to-b from-[#3b82f6] to-[#2456c7]" />
        <h1 className="text-[15px] font-extrabold text-[#1b2942]">공정 모니터링 종합 현황</h1>
        <span className="text-[11px] text-[#98a3b3]">
          납기 판정 = MPS 계획종료일 · 전 수치 DB 교차검증(7/14)
        </span>
        <span className="ml-auto flex items-center gap-2">
          <Link href="/monit/overview/tv" className={LINK_CLS}>TV 모드</Link>
        </span>
      </header>

      {/* KPI — 전부 단위 명시 */}
      <div className="flex shrink-0 flex-wrap gap-2.5">
        <Kpi
          label="납기초과"
          unit="호기"
          value={String(overdueAll.length)}
          sub={`CPT ${unitDigests[0].overdue.length} · 특장 ${unitDigests[1].overdue.length} · AT ${unitDigests[2].overdue.length} — 계획종료일 경과·미완`}
          tone="red"
          href="/pop/unit-progress"
        />
        <Kpi
          label="납기임박 (7일)"
          unit="호기"
          value={String(dueSoonTotal)}
          sub="이번 주 내 계획종료 도래"
          tone={dueSoonTotal > 0 ? "amber" : "green"}
          href="/pop/unit-progress"
        />
        <Kpi
          label="지연 위험 (예측)"
          unit="호기"
          value={String(riskTotal)}
          sub={`CPT ${riskCounts[0]} · 특장 ${riskCounts[1]} — 남은 표준공수 > 출하예정까지 잔여일`}
          tone={riskTotal > 0 ? "red" : "green"}
          href="/pop/unit-progress"
        />
        <Kpi
          label="미결 공정이상"
          unit="건"
          value={String(pe?.summary.open ?? "-")}
          sub={
            pe?.summary.maxAgingDays != null
              ? `최장 ${pe.summary.maxAgingDays}일 방치 · 접수기록 ${pe.summary.receivedCnt}`
              : undefined
          }
          tone="red"
          href="/pop/proc-error"
        />
        <Kpi
          label="30일 완성"
          unit="호기"
          value={String(completed30.reduce((a, b) => a + b, 0))}
          sub={`CPT ${completed30[0]} · 특장 ${completed30[1]} · AT ${completed30[2]} — 전공정완료 기준`}
          tone="green"
          href="/pop/speed"
        />
      </div>

      {/* 액션 큐 — 이름 있는 Top 목록 */}
      <div className="grid shrink-0 grid-cols-1 gap-2.5 xl:grid-cols-2">
        <section className={CARD_CLS}>
          <div className={CARD_HD_CLS}>
            <h2 className={CARD_TITLE_CLS}>지금 확인할 납기초과 호기</h2>
            <span className="text-[11px] text-[#98a3b3]">초과일 김 + 진행률 낮음 우선</span>
            <Link href="/pop/unit-progress" className={`ml-auto ${LINK_CLS}`}>호기 진행 상세</Link>
          </div>
          <div className="py-1">
            {overdueAll.slice(0, 8).map((u) => (
              <OverdueRow key={`${u.factUnit ?? u.line}-${u.prodPlanSeq}`} u={u} />
            ))}
            {overdueAll.length === 0 && (
              <p className="px-3.5 py-3 text-[12px] text-[#1f8a3b]">납기초과 호기 없음</p>
            )}
            {overdueAll.length > 8 && (
              <p className="px-3.5 py-1.5 text-[10.5px] text-[#98a3b3]">
                외 {overdueAll.length - 8}대 — 호기 진행 상세에서 전체 확인
              </p>
            )}
          </div>
        </section>

        <section className={CARD_CLS}>
          <div className={CARD_HD_CLS}>
            <h2 className={CARD_TITLE_CLS}>오래 방치된 공정이상</h2>
            <span className="text-[11px] text-[#98a3b3]">
              전량 미접수 — 처리 담당 지정이 첫 조치
            </span>
            <Link href="/pop/proc-error" className={`ml-auto ${LINK_CLS}`}>이상 대시보드</Link>
          </div>
          <div className="py-1">
            {openErrorRows.slice(0, 8).map((r) => (
              <div key={r.procStopSeq} className="flex items-center gap-2 border-b border-[#f4f6fa] px-3.5 py-1.5">
                <span className="w-[52px] shrink-0 rounded-full bg-[#fdecea] px-1.5 py-0.5 text-center text-[10.5px] font-bold text-[#c0392b]">
                  {r.agingDays != null ? `${r.agingDays}일` : "-"}
                </span>
                <span className="w-[86px] shrink-0 truncate text-[11px] font-bold text-[#44546b]">{r.stopTypeName}</span>
                <span className="w-[120px] shrink-0 truncate text-[11.5px] text-[#26324a]">
                  {r.modelName ? `${r.modelName}${r.serialNo ? ` #${r.serialNo}` : ""}` : r.factUnitName}
                </span>
                <span className="min-w-0 flex-1 truncate text-[11px] text-[#5a6b82]" title={r.stopRemark}>
                  {r.stopRemark || "(내용 없음)"}
                </span>
                <span className="shrink-0 rounded-full bg-[#eef4ff] px-1.5 py-0.5 text-[10px] font-bold text-[#2456c7]">
                  부서 {r.depts.length}
                </span>
              </div>
            ))}
            {procErrorQ.isSuccess && openErrorRows.length === 0 && (
              <p className="px-3.5 py-3 text-[12px] text-[#1f8a3b]">미결 이상 없음</p>
            )}
          </div>
        </section>
      </div>

      {/* 라인 카드 — 호기 단위 */}
      <div className="grid shrink-0 grid-cols-1 gap-2.5 lg:grid-cols-3">
        {unitDigests.map((d, i) => (
          <section key={d.factUnit} className={CARD_CLS}>
            <div className={CARD_HD_CLS}>
              <h2 className={CARD_TITLE_CLS}>{d.label} 라인</h2>
              <span className={UNIT_TAG}>호기</span>
              <Link href="/pop/speed" className={`ml-auto ${LINK_CLS}`}>속도 상세</Link>
            </div>
            <div className="grid grid-cols-4 gap-1 px-3.5 py-2 text-center">
              <div>
                <p className="text-[10px] font-bold text-[#98a3b3]">진행</p>
                <p className="text-[18px] font-extrabold text-[#1b2942]">{d.totalUnits}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-[#98a3b3]">7일내 활동</p>
                <p className="text-[18px] font-extrabold text-[#1f8a3b]">{d.active7}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-[#98a3b3]">납기초과</p>
                <p className={`text-[18px] font-extrabold ${d.overdue.length ? "text-[#c0392b]" : "text-[#1b2942]"}`}>
                  {d.overdue.length}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-[#98a3b3]">30일 완성</p>
                <p className="text-[18px] font-extrabold text-[#1b2942]">{completed30[i]}</p>
              </div>
            </div>
            <div className="border-t border-[#f0f3f7] py-1">
              <p className="px-3.5 pt-1 pb-0.5 text-[10px] font-bold text-[#98a3b3]">
                느린 공정 Top3 <span className="font-normal">(작업 평균 소요일, 30일)</span>
              </p>
              {bnDigests[i].top.map((b) => (
                <div key={b.procTypeSeq} className="flex items-center gap-2 px-3.5 py-0.5">
                  <span className="w-[130px] shrink-0 truncate text-[11px] font-semibold text-[#44546b]" title={b.procTypeName}>
                    {b.procTypeName}
                  </span>
                  <HBar
                    pct={(b.avgWorkingDays / Math.max(1, bnDigests[i].top[0]?.avgWorkingDays ?? 1)) * 100}
                    color={isCriticalBottleneck(b, bnDigests[i].factUnit) ? "#c0392b" : "#2a63d6"}
                  />
                  <span className="w-[44px] shrink-0 text-right text-[11.5px] font-extrabold text-[#26324a]">
                    {b.avgWorkingDays.toFixed(1)}일
                  </span>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      {/* 하단: 주간 추이 + 공정이상 분포 */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 xl:grid-cols-2">
        <section className={`${CARD_CLS} flex flex-col`}>
          <div className={CARD_HD_CLS}>
            <h2 className={CARD_TITLE_CLS}>주간 종료 작업량 · 평균 소요일</h2>
            <span className={UNIT_TAG}>작업</span>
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
            <span className="ml-auto text-[11px] text-[#98a3b3]">3개월 · 자동종료+작업완료 기준</span>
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
                {trendQ.isFetching ? "불러오는 중…" : "종료 작업 없음"}
              </p>
            )}
          </div>
        </section>

        <section className={`${CARD_CLS} flex flex-col`}>
          <div className={CARD_HD_CLS}>
            <h2 className={CARD_TITLE_CLS}>공정이상 분포</h2>
            <span className={UNIT_TAG}>건</span>
            <span className="text-[11px] text-[#98a3b3]">최종 발생 {pe?.summary.lastStopDate ?? "-"}</span>
            <Link href="/pop/proc-error" className={`ml-auto ${LINK_CLS}`}>상세</Link>
          </div>
          <div className="grid flex-1 grid-cols-2 gap-1 py-1.5">
            <div>
              <p className="px-3.5 pb-0.5 text-[10.5px] font-bold text-[#98a3b3]">유형별 (미결)</p>
              {(pe?.byStopType ?? []).map((s) => (
                <div key={s.stopType} className="flex items-center gap-2 px-3.5 py-1">
                  <span className="w-[96px] shrink-0 truncate text-[11.5px] font-semibold text-[#44546b]">{s.name}</span>
                  <HBar pct={(s.openCnt / Math.max(1, pe?.summary.open ?? 1)) * 100} color="#e0592e" />
                  <span className="w-[34px] shrink-0 text-right text-[11.5px] font-extrabold text-[#26324a]">{s.openCnt}</span>
                </div>
              ))}
            </div>
            <div>
              <p className="px-3.5 pb-0.5 text-[10.5px] font-bold text-[#98a3b3]">부서별 미결 Top</p>
              {(pe?.byDept ?? []).slice(0, 6).map((d) => (
                <div key={d.deptSeq} className="flex items-center gap-2 px-3.5 py-1">
                  <span className="w-[96px] shrink-0 truncate text-[11.5px] font-semibold text-[#44546b]">
                    {d.deptName || `부서 ${d.deptSeq}`}
                  </span>
                  <HBar pct={(d.openCnt / Math.max(1, pe?.byDept?.[0]?.openCnt ?? 1)) * 100} color="#c0392b" />
                  <span className="w-[34px] shrink-0 text-right text-[11.5px] font-extrabold text-[#26324a]">{d.openCnt}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* 정의 각주 */}
      <footer className="shrink-0 rounded-xl border border-[#e9edf3] bg-white px-4 py-2 text-[10.5px] leading-relaxed text-[#8a99ab]">
        <b>정의</b> — 호기: 생산계획(로트) 단위 · 작업: 공정 작업지시 행 · 납기초과: 진행률&lt;100%이고 MPS
        계획종료일(EndDate)이 지난 호기 · 진행률: 완료공정/계획공정 · 완성: 로트의 전 공정이 완료(자동종료+작업완료)된
        호기 — 라인 공통 지표(완성확인 ChkInfo는 CP 전용이라 미사용). 특장 0은 현장 작업완료 처리 미정착 탓 ·
        종료 작업: WorkStatus 자동종료+작업완료 (EndYN 미사용 — 2026-07-14 판정 표준)
      </footer>
    </div>
  );
}
