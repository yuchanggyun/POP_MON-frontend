// app/(protected)/pop/speed/Client.tsx
// POP 공정별 생산속도 분석 (주간계획 (7)) — 구버전 :3001 kpi/bottleneck 이식 화면.
// 사이클타임(세션 기반) + 병목 랭킹(판정 교정: 진행=작업중, 완료=자동종료·작업완료)
// + 공정 드릴다운(미종결 호기 + 소요일 분포). 조회 전용, "관제실 라이트" 팔레트(delays 계승).
// 계획: docs/superpowers/plans/2026-07-13-pop-speed-analysis.md
// parity: docs/superpowers/specs/2026-07-14-pop-speed-parity.md (사이클타임 20/20 일치)

"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  fetchBottlenecks,
  fetchCycleTimes,
  fetchProcessDetail,
  type BottleneckRow,
} from "./_lib/speedApi";

const NUM_FONT = "Bahnschrift, 'Segoe UI', Pretendard, sans-serif";
const HEADER_TH =
  "border border-[#c9d4e0] bg-[#eef3f8] px-2 py-1 text-center text-[11.5px] font-bold text-[#33445a] whitespace-nowrap";
const CELL_TD = "border border-[#e1e8f0] px-2 py-[3px] text-[12.5px]";
const CARD_CLS =
  "flex min-h-0 flex-col rounded-[6px] border border-[#d8e0e9] bg-white shadow-[0_1px_4px_rgba(22,34,47,0.06)]";
const CARD_HD =
  "flex items-center gap-2 border-b border-[#e4eaf1] px-3 py-2 text-[13px] font-extrabold text-[#16222f]";
const SEG_BTN = (active: boolean) =>
  `rounded-[3px] px-3 py-1.5 text-[12.5px] font-bold transition ${
    active
      ? "bg-[#1e5fb4] text-white shadow-[0_1px_3px_rgba(30,95,180,0.35)]"
      : "bg-white text-[#44546b] border border-[#c3cedb] hover:bg-[#f2f7fc]"
  }`;

const FACT_UNITS = [
  { value: 2, label: "CPT" },
  { value: 3, label: "특장" },
  { value: 4, label: "AT" },
];
const DAY_OPTIONS = [7, 30, 90];

/** 구버전 심각도 규칙 유지: 평균 7일+/대기 3+ 심각, 4일+/대기 2+ 경고 */
function severityTone(b: BottleneckRow): { bg: string; fg: string; label: string } | null {
  if (b.avgWorkingDays >= 7 || b.waitingCount >= 3)
    return { bg: "#fde8e8", fg: "#b42318", label: "심각" };
  if (b.avgWorkingDays >= 4 || b.waitingCount >= 2)
    return { bg: "#fef3e2", fg: "#b54708", label: "경고" };
  return null;
}

const fmtYmd = (v: string): string =>
  /^\d{8}$/.test(v) ? `${v.slice(2, 4)}.${v.slice(4, 6)}.${v.slice(6, 8)}` : v || "-";

function HBar({ ratio, color }: { ratio: number; color: string }) {
  return (
    <span className="inline-block h-[9px] w-full max-w-[160px] overflow-hidden rounded-[2px] bg-[#eef3f8] align-middle">
      <span
        className="block h-full rounded-[2px]"
        style={{ width: `${Math.max(Math.min(ratio, 1) * 100, 2)}%`, background: color }}
      />
    </span>
  );
}

export default function SpeedClient() {
  const searchParams = useSearchParams();
  const apiBase = searchParams.get("apiBase");

  const [factUnit, setFactUnit] = useState(2); // 구화면 기본 CPT
  const [days, setDays] = useState(30);
  const [selectedProc, setSelectedProc] = useState<BottleneckRow | null>(null);

  const cycleQ = useQuery({
    queryKey: ["speedCycle", factUnit, days, apiBase],
    queryFn: () => fetchCycleTimes({ factUnit, days }, apiBase),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const bottleneckQ = useQuery({
    queryKey: ["speedBottleneck", factUnit, days, apiBase],
    queryFn: () => fetchBottlenecks({ factUnit, days }, apiBase),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const detailQ = useQuery({
    queryKey: ["speedDetail", factUnit, selectedProc?.procTypeSeq, apiBase],
    queryFn: () =>
      fetchProcessDetail(
        { factUnit, procTypeSeq: selectedProc!.procTypeSeq },
        apiBase,
      ),
    enabled: selectedProc != null,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const cycles = cycleQ.data ?? [];
  const bottlenecks = bottleneckQ.data ?? [];
  const cycleMax = Math.max(1, ...cycles.map((c) => c.avgHours));
  const bnMax = Math.max(1, ...bottlenecks.map((b) => b.avgWorkingDays));
  const loadError = cycleQ.isError || bottleneckQ.isError;

  const selectFactUnit = (v: number) => {
    setFactUnit(v);
    setSelectedProc(null);
  };

  return (
    <div className="flex h-screen flex-col gap-2 bg-[#f2f7fc] p-2.5 text-[#16222f]">
      <header className="flex shrink-0 flex-wrap items-center gap-2.5 rounded-[6px] border border-[#d8e0e9] bg-white px-3.5 py-2.5 shadow-[0_1px_4px_rgba(22,34,47,0.06)]">
        <span className="h-5 w-1 rounded bg-[#1e5fb4]" />
        <h1 className="text-[15px] font-extrabold">공정별 생산속도 분석</h1>
        <span className="flex gap-1">
          {FACT_UNITS.map((f) => (
            <button key={f.value} type="button" onClick={() => selectFactUnit(f.value)} className={SEG_BTN(f.value === factUnit)}>
              {f.label}
            </button>
          ))}
        </span>
        <span className="ml-2 text-[11px] font-bold tracking-[0.08em] text-[#5b6b7c] uppercase">기간</span>
        <span className="flex gap-1">
          {DAY_OPTIONS.map((d) => (
            <button key={d} type="button" onClick={() => setDays(d)} className={SEG_BTN(d === days)}>
              {d}일
            </button>
          ))}
        </span>
        <span className="ml-auto text-[11px] text-[#5b6b7c]">
          진행=작업중 · 완료=자동종료+작업완료 · 대기·중단=그 외 (판정 교정 2026-07-14)
          {cycleQ.isFetching || bottleneckQ.isFetching ? " · 조회 중…" : ""}
          {loadError ? " · 조회 실패 — 백엔드(:3003) 확인" : ""}
        </span>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 xl:grid-cols-2">
        {/* 사이클타임 */}
        <section className={CARD_CLS}>
          <div className={CARD_HD}>
            공정별 평균 사이클타임
            <span className="rounded-full bg-[#eef4ff] px-2 py-0.5 text-[11px] font-bold text-[#1e5fb4]">{cycles.length}</span>
            <span className="ml-auto text-[11px] font-normal text-[#5b6b7c]">작업자 세션 기반 · 표본 3건+ · 최근 {days}일</span>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-2">
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className={HEADER_TH}>공정</th>
                  <th className={HEADER_TH}>평균(h)</th>
                  <th className={`${HEADER_TH} w-[180px]`}></th>
                  <th className={HEADER_TH}>표본</th>
                </tr>
              </thead>
              <tbody>
                {cycles.map((c, i) => (
                  <tr key={c.procTypeSeq} style={{ background: i % 2 ? "#f8fbfe" : "white" }}>
                    <td className={CELL_TD}>{c.procTypeName}</td>
                    <td className={`${CELL_TD} text-right font-bold`} style={{ fontFamily: NUM_FONT }}>{c.avgHours.toFixed(2)}</td>
                    <td className={CELL_TD}><HBar ratio={c.avgHours / cycleMax} color="#1e5fb4" /></td>
                    <td className={`${CELL_TD} text-right text-[#5b6b7c]`} style={{ fontFamily: NUM_FONT }}>{c.sampleN}</td>
                  </tr>
                ))}
                {!cycleQ.isPending && cycles.length === 0 && (
                  <tr><td colSpan={4} className="px-3 py-6 text-center text-[12px] text-[#8a99ab]">표본 3건 이상 공정이 없습니다</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* 병목 랭킹 */}
        <section className={CARD_CLS}>
          <div className={CARD_HD}>
            병목 공정 랭킹
            <span className="rounded-full bg-[#eef4ff] px-2 py-0.5 text-[11px] font-bold text-[#1e5fb4]">{bottlenecks.length}</span>
            <span className="ml-auto text-[11px] font-normal text-[#5b6b7c]">행 클릭 → 미종결 호기·분포 · 소요일 = 시작~종료(미종결은 오늘까지)</span>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-2">
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className={HEADER_TH}>#</th>
                  <th className={HEADER_TH}>공정</th>
                  <th className={HEADER_TH}>평균일</th>
                  <th className={`${HEADER_TH} w-[150px]`}></th>
                  <th className={HEADER_TH}>최대</th>
                  <th className={HEADER_TH}>대기·중단</th>
                  <th className={HEADER_TH}>진행</th>
                  <th className={HEADER_TH}>완료</th>
                </tr>
              </thead>
              <tbody>
                {bottlenecks.map((b, i) => {
                  const tone = severityTone(b);
                  const active = selectedProc?.procTypeSeq === b.procTypeSeq;
                  return (
                    <tr
                      key={b.procTypeSeq}
                      onClick={() => setSelectedProc(active ? null : b)}
                      className="cursor-pointer transition hover:bg-[#eef4ff]"
                      style={{ background: active ? "#e3edfb" : tone ? tone.bg : i % 2 ? "#f8fbfe" : "white" }}
                    >
                      <td className={`${CELL_TD} text-center text-[#5b6b7c]`} style={{ fontFamily: NUM_FONT }}>{i + 1}</td>
                      <td className={CELL_TD}>
                        {b.procTypeName}
                        {tone && (
                          <span className="ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold" style={{ background: "white", color: tone.fg }}>
                            {tone.label}
                          </span>
                        )}
                      </td>
                      <td className={`${CELL_TD} text-right font-bold`} style={{ fontFamily: NUM_FONT, color: tone?.fg ?? "#16222f" }}>
                        {b.avgWorkingDays.toFixed(1)}
                      </td>
                      <td className={CELL_TD}><HBar ratio={b.avgWorkingDays / bnMax} color={tone?.fg ?? "#1e5fb4"} /></td>
                      <td className={`${CELL_TD} text-right`} style={{ fontFamily: NUM_FONT }}>{b.maxWorkingDays}</td>
                      <td className={`${CELL_TD} text-right`} style={{ fontFamily: NUM_FONT }}>{b.waitingCount}</td>
                      <td className={`${CELL_TD} text-right text-[#1f8a3b]`} style={{ fontFamily: NUM_FONT }}>{b.inProgressCount}</td>
                      <td className={`${CELL_TD} text-right text-[#5b6b7c]`} style={{ fontFamily: NUM_FONT }}>{b.completedCount}</td>
                    </tr>
                  );
                })}
                {!bottleneckQ.isPending && bottlenecks.length === 0 && (
                  <tr><td colSpan={8} className="px-3 py-6 text-center text-[12px] text-[#8a99ab]">데이터가 없습니다</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* 드릴다운 */}
      {selectedProc && (
        <section className={`${CARD_CLS} max-h-[42vh] shrink-0`}>
          <div className={CARD_HD}>
            {selectedProc.procTypeName} — 미종결 호기 {detailQ.data?.waitingList.length ?? "…"}건
            <span className="ml-auto text-[11px] font-normal text-[#5b6b7c]">분포 = 최근 30일 시작 작업 소요일</span>
            <button type="button" onClick={() => setSelectedProc(null)} className="rounded border border-[#c3cedb] px-2 py-0.5 text-[11px] font-bold text-[#44546b] hover:bg-[#f2f7fc]">
              닫기
            </button>
          </div>
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-hidden p-2 lg:grid-cols-[1fr_260px]">
            <div className="min-h-0 overflow-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <th className={HEADER_TH}>호기</th>
                    <th className={HEADER_TH}>기종</th>
                    <th className={HEADER_TH}>상태</th>
                    <th className={HEADER_TH}>시작일</th>
                    <th className={HEADER_TH}>경과일</th>
                  </tr>
                </thead>
                <tbody>
                  {(detailQ.data?.waitingList ?? []).map((w, i) => (
                    <tr key={`${w.serialNo}-${i}`} style={{ background: i % 2 ? "#f8fbfe" : "white" }}>
                      <td className={`${CELL_TD} font-bold`} style={{ fontFamily: NUM_FONT }}>{w.serialNo || "-"}</td>
                      <td className={CELL_TD}>{w.model || "-"}</td>
                      <td className={`${CELL_TD} text-center`}>
                        <span
                          className="rounded-full px-1.5 py-0.5 text-[10.5px] font-bold"
                          style={w.status === "inProgress" ? { background: "#eafaf0", color: "#1f8a3b" } : { background: "#fef3e2", color: "#b54708" }}
                        >
                          {w.status === "inProgress" ? "작업중" : "대기·중단"}
                        </span>
                      </td>
                      <td className={`${CELL_TD} text-center`} style={{ fontFamily: NUM_FONT }}>{fmtYmd(w.workingStDate)}</td>
                      <td className={`${CELL_TD} text-right font-bold`} style={{ fontFamily: NUM_FONT }}>{w.waitingDays}</td>
                    </tr>
                  ))}
                  {detailQ.isSuccess && detailQ.data.waitingList.length === 0 && (
                    <tr><td colSpan={5} className="px-3 py-4 text-center text-[12px] text-[#8a99ab]">미종결 호기 없음</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col gap-1.5 overflow-auto">
              {(detailQ.data?.distribution ?? []).map((d) => {
                const distMax = Math.max(1, ...(detailQ.data?.distribution ?? []).map((x) => x.count));
                return (
                  <div key={d.bucket} className="flex items-center gap-2">
                    <span className="w-[46px] shrink-0 text-right text-[11.5px] font-bold text-[#44546b]">{d.bucket}</span>
                    <HBar ratio={d.count / distMax} color="#1e5fb4" />
                    <span className="w-[30px] text-right text-[12px] font-bold" style={{ fontFamily: NUM_FONT }}>{d.count}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
