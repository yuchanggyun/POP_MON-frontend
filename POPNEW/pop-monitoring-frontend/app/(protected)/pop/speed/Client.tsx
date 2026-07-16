// app/(protected)/pop/speed/Client.tsx
// POP 공정별 생산속도 분석 (주간계획 (7)).
//
// 2026-07-16 구조 교정 — 구화면은 공정흐름(ProcTypeSeq) 한 축으로만 집계하면서 라벨은 "공정"이라
// 불렀고, 세 지표가 각각 다른 축(실작업 시간 / 달력일)으로 섞여 있었다. 실적 1행의 단위는
// (ProdPlanSeq, PoPProcSeq, ProcTypeSeq, ProcSeq) 4중키다. 이제 흐름 → 세부공정 흐름도로 내려가고
// 축을 3개로 분리한다: 실작업h(일별 span 합) / 리드타임일(창내 종료) / 체류일(미종결, 평균 미합산).
// 60일 무활동 미종결은 화석으로 분리 표기한다.
// 근거: docs/superpowers/specs/2026-07-16-pop-speed-structure-probe.md

"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  fetchFlowSpeeds,
  fetchFlowSteps,
  fetchStepUnits,
  type FlowSpeedRow,
  type FlowStepRow,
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

/**
 * 사업부별 리드타임 P90 (2026-07-16 실측 — 90일 창 종료행, n = CP 590 / 특장 102 / AT 788).
 * 구화면의 공통 7일 임계는 근거가 없었다 — 실측 P90이 사업부간 38배(CP 6 / AT 2 / 특장 77) 차이라
 * 공통값은 AT의 지연을 놓치고 특장을 전부 빨갛게 칠한다.
 */
const LEAD_P90: Record<number, number> = { 2: 6, 3: 77, 4: 2 };
const p90Of = (factUnit: number): number => LEAD_P90[factUnit] ?? 6;

const fmtYmd = (v: string): string =>
  /^\d{8}$/.test(v) ? `${v.slice(2, 4)}.${v.slice(4, 6)}.${v.slice(6, 8)}` : v || "-";

/** 표본 없음은 '-'. 0으로 적으면 "0일 만에 끝나는 공정"으로 오독된다 */
const fmtNum = (v: number | null, digits = 1): string =>
  v === null ? "-" : v.toFixed(digits);

function HBar({ ratio, color }: { ratio: number; color: string }) {
  return (
    <span className="inline-block h-[9px] w-full max-w-[150px] overflow-hidden rounded-[2px] bg-[#eef3f8] align-middle">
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

  const [factUnit, setFactUnit] = useState(2);
  const [days, setDays] = useState(30);
  const [flow, setFlow] = useState<FlowSpeedRow | null>(null);
  const [step, setStep] = useState<FlowStepRow | null>(null);

  const flowsQ = useQuery({
    queryKey: ["speedFlows", factUnit, days, apiBase],
    queryFn: () => fetchFlowSpeeds({ factUnit, days }, apiBase),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const stepsQ = useQuery({
    queryKey: ["speedSteps", factUnit, days, flow?.procTypeSeq, apiBase],
    queryFn: () =>
      fetchFlowSteps({ factUnit, days, procTypeSeq: flow!.procTypeSeq }, apiBase),
    enabled: flow != null,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const unitsQ = useQuery({
    queryKey: ["speedUnits", factUnit, flow?.procTypeSeq, step?.procSeq, apiBase],
    queryFn: () =>
      fetchStepUnits(
        { factUnit, procTypeSeq: flow!.procTypeSeq, procSeq: step!.procSeq },
        apiBase,
      ),
    enabled: flow != null && step != null,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const flows = flowsQ.data ?? [];
  const steps = stepsQ.data ?? [];
  const units = unitsQ.data ?? [];
  const p90 = p90Of(factUnit);
  const leadMax = Math.max(1, ...flows.map((f) => f.avgLeadDays ?? 0));
  const stepWorkMax = Math.max(1, ...steps.map((s) => s.avgWorkHours ?? 0));

  const selectFactUnit = (v: number) => {
    setFactUnit(v);
    setFlow(null);
    setStep(null);
  };
  const selectFlow = (f: FlowSpeedRow) => {
    setFlow(flow?.procTypeSeq === f.procTypeSeq ? null : f);
    setStep(null);
  };

  return (
    <div className="flex h-screen flex-col gap-2 bg-[#f2f7fc] p-2.5 text-[#16222f]">
      <header className="flex shrink-0 flex-wrap items-center gap-2.5 rounded-[6px] border border-[#d8e0e9] bg-white px-3.5 py-2.5 shadow-[0_1px_4px_rgba(22,34,47,0.06)]">
        <span className="h-5 w-1 rounded bg-[#1e5fb4]" />
        <h1 className="text-[15px] font-extrabold">공정흐름 · 세부공정 생산속도</h1>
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
          실작업h=작업자 일별 실작업 합 · 리드일=최근 {days}일 <b>완료</b> 작업의 시작~종료 · 체류=미종결 경과
          {flowsQ.isFetching ? " · 조회 중…" : ""}
          {flowsQ.isError ? " · 조회 실패 — 백엔드(:3003) 확인" : ""}
        </span>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 xl:grid-cols-[1.15fr_1fr]">
        {/* 공정흐름 랭킹 */}
        <section className={CARD_CLS}>
          <div className={CARD_HD}>
            공정흐름 랭킹
            <span className="rounded-full bg-[#eef4ff] px-2 py-0.5 text-[11px] font-bold text-[#1e5fb4]">{flows.length}</span>
            <span className="ml-auto text-[11px] font-normal text-[#5b6b7c]">
              행 클릭 → 세부공정 흐름도 · 느림 기준 = {FACT_UNITS.find((f) => f.value === factUnit)?.label} P90 {p90}일
            </span>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-2">
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className={HEADER_TH}>#</th>
                  <th className={HEADER_TH}>공정흐름</th>
                  <th className={HEADER_TH}>단계</th>
                  <th className={HEADER_TH}>실작업h</th>
                  <th className={HEADER_TH}>리드일</th>
                  <th className={`${HEADER_TH} w-[120px]`}></th>
                  <th className={HEADER_TH}>완료</th>
                  <th className={HEADER_TH}>진행</th>
                  <th className={HEADER_TH}>대기</th>
                  <th className={HEADER_TH}>화석</th>
                </tr>
              </thead>
              <tbody>
                {flows.map((f, i) => {
                  const slow = f.avgLeadDays !== null && f.avgLeadDays >= p90;
                  const active = flow?.procTypeSeq === f.procTypeSeq;
                  return (
                    <tr
                      key={f.procTypeSeq}
                      onClick={() => selectFlow(f)}
                      className="cursor-pointer transition hover:bg-[#eef4ff]"
                      style={{ background: active ? "#e3edfb" : slow ? "#fde8e8" : i % 2 ? "#f8fbfe" : "white" }}
                    >
                      <td className={`${CELL_TD} text-center text-[#5b6b7c]`} style={{ fontFamily: NUM_FONT }}>{i + 1}</td>
                      <td className={CELL_TD}>
                        {f.procTypeName}
                        {slow && (
                          <span className="ml-1.5 rounded-full bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#b42318]">느림</span>
                        )}
                      </td>
                      <td className={`${CELL_TD} text-right text-[#5b6b7c]`} style={{ fontFamily: NUM_FONT }}>{f.stepCount}</td>
                      <td className={`${CELL_TD} text-right`} style={{ fontFamily: NUM_FONT }} title={`표본 ${f.workSampleN}건`}>
                        {fmtNum(f.avgWorkHours, 1)}
                      </td>
                      <td className={`${CELL_TD} text-right font-bold`} style={{ fontFamily: NUM_FONT, color: slow ? "#b42318" : "#16222f" }}>
                        {fmtNum(f.avgLeadDays, 1)}
                      </td>
                      <td className={CELL_TD}>
                        <HBar ratio={(f.avgLeadDays ?? 0) / leadMax} color={slow ? "#b42318" : "#1e5fb4"} />
                      </td>
                      <td className={`${CELL_TD} text-right text-[#5b6b7c]`} style={{ fontFamily: NUM_FONT }}>{f.completedCount}</td>
                      <td className={`${CELL_TD} text-right text-[#1f8a3b]`} style={{ fontFamily: NUM_FONT }}>{f.inProgressCount}</td>
                      <td className={`${CELL_TD} text-right`} style={{ fontFamily: NUM_FONT, color: f.waitingCount > 0 ? "#b54708" : "#8a99ab" }}>
                        {f.waitingCount}
                      </td>
                      <td
                        className={`${CELL_TD} text-right text-[#8a99ab]`}
                        style={{ fontFamily: NUM_FONT }}
                        title="60일 이상 활동 없는 미종결 — 평균·대기에서 제외"
                      >
                        {f.fossilCount || "-"}
                      </td>
                    </tr>
                  );
                })}
                {!flowsQ.isPending && flows.length === 0 && (
                  <tr><td colSpan={10} className="px-3 py-6 text-center text-[12px] text-[#8a99ab]">데이터가 없습니다</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* 세부공정 흐름도 */}
        <section className={CARD_CLS}>
          <div className={CARD_HD}>
            세부공정 흐름도
            {flow && <span className="rounded-full bg-[#eef4ff] px-2 py-0.5 text-[11px] font-bold text-[#1e5fb4]">{flow.procTypeName}</span>}
            <span className="ml-auto text-[11px] font-normal text-[#5b6b7c]">
              {flow ? "단계 클릭 → 미종결 호기" : "왼쪽에서 공정흐름을 선택하세요"}
            </span>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-3">
            {!flow && (
              <p className="px-3 py-8 text-center text-[12px] text-[#8a99ab]">
                공정흐름을 선택하면 하위 세부공정이 흐름 순서대로 펼쳐집니다
              </p>
            )}
            {flow && stepsQ.isPending && (
              <p className="px-3 py-8 text-center text-[12px] text-[#8a99ab]">조회 중…</p>
            )}
            {flow &&
              steps.map((s, i) => {
                const active = step?.procSeq === s.procSeq;
                const noSample = s.workSampleN === 0;
                return (
                  <div key={s.procSeq} className="relative pl-6">
                    {i < steps.length - 1 && (
                      <span className="absolute left-[9px] top-[26px] bottom-[-6px] w-[2px] bg-[#d8e0e9]" />
                    )}
                    <span
                      className="absolute left-0 top-[7px] flex h-[19px] w-[19px] items-center justify-center rounded-full text-[10px] font-extrabold text-white"
                      style={{ background: s.procNo >= 9999 ? "#8a99ab" : "#1e5fb4", fontFamily: NUM_FONT }}
                      title={s.procNo >= 9999 ? "계획(공정흐름)에 없는 실적" : `흐름 순서 ${s.procNo}`}
                    >
                      {s.procNo >= 9999 ? "?" : s.procNo}
                    </span>
                    <button
                      type="button"
                      onClick={() => setStep(active ? null : s)}
                      className="mb-1.5 w-full rounded-[5px] border px-2.5 py-1.5 text-left transition hover:bg-[#f2f7fc]"
                      style={{
                        borderColor: active ? "#1e5fb4" : "#e1e8f0",
                        background: active ? "#e3edfb" : "white",
                      }}
                    >
                      <div className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-[12.5px] font-bold" title={s.procName}>
                          {s.procName || `(세부공정 ${s.procSeq})`}
                        </span>
                        <span className="shrink-0 text-[12.5px] font-extrabold" style={{ fontFamily: NUM_FONT }}>
                          {fmtNum(s.avgWorkHours, 1)}
                          <span className="ml-0.5 text-[10px] font-normal text-[#5b6b7c]">h</span>
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <HBar ratio={(s.avgWorkHours ?? 0) / stepWorkMax} color={noSample ? "#c3cedb" : "#1e5fb4"} />
                        <span className="shrink-0 text-[10.5px] text-[#5b6b7c]" style={{ fontFamily: NUM_FONT }}>
                          리드 {fmtNum(s.avgLeadDays, 1)}일 · 표본 {s.workSampleN}
                        </span>
                        <span className="ml-auto shrink-0 text-[10.5px]" style={{ fontFamily: NUM_FONT }}>
                          <span className="text-[#5b6b7c]">완료 {s.completedCount}</span>
                          {s.inProgressCount > 0 && <span className="ml-1.5 text-[#1f8a3b]">진행 {s.inProgressCount}</span>}
                          {s.waitingCount > 0 && <span className="ml-1.5 text-[#b54708]">대기 {s.waitingCount}</span>}
                          {s.fossilCount > 0 && <span className="ml-1.5 text-[#8a99ab]">화석 {s.fossilCount}</span>}
                        </span>
                      </div>
                    </button>
                  </div>
                );
              })}
            {flow && stepsQ.isSuccess && steps.length === 0 && (
              <p className="px-3 py-8 text-center text-[12px] text-[#8a99ab]">세부공정이 없습니다</p>
            )}
          </div>
        </section>
      </div>

      {/* 세부공정 미종결 호기 */}
      {flow && step && (
        <section className={`${CARD_CLS} max-h-[34vh] shrink-0`}>
          <div className={CARD_HD}>
            {step.procName} — 미종결 호기 {unitsQ.isPending ? "…" : units.length}건
            <span className="ml-auto text-[11px] font-normal text-[#5b6b7c]">
              체류=시작~오늘 · 무활동=마지막 활동 이후 · 60일+ 무활동은 화석
            </span>
            <button type="button" onClick={() => setStep(null)} className="rounded border border-[#c3cedb] px-2 py-0.5 text-[11px] font-bold text-[#44546b] hover:bg-[#f2f7fc]">
              닫기
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-2">
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className={HEADER_TH}>호기</th>
                  <th className={HEADER_TH}>기종</th>
                  <th className={HEADER_TH}>상태</th>
                  <th className={HEADER_TH}>시작일</th>
                  <th className={HEADER_TH}>체류일</th>
                  <th className={HEADER_TH}>무활동일</th>
                </tr>
              </thead>
              <tbody>
                {units.map((u, i) => (
                  <tr
                    key={`${u.serialNo}-${i}`}
                    style={{ background: u.isFossil ? "#f6f8fa" : i % 2 ? "#f8fbfe" : "white", opacity: u.isFossil ? 0.66 : 1 }}
                  >
                    <td className={`${CELL_TD} font-bold`} style={{ fontFamily: NUM_FONT }}>{u.serialNo || "-"}</td>
                    <td className={CELL_TD}>{u.model || "-"}</td>
                    <td className={`${CELL_TD} text-center`}>
                      {u.isFossil ? (
                        <span className="rounded-full bg-[#eceff3] px-1.5 py-0.5 text-[10.5px] font-bold text-[#7a8899]">화석</span>
                      ) : (
                        <span
                          className="rounded-full px-1.5 py-0.5 text-[10.5px] font-bold"
                          style={u.status === "inProgress" ? { background: "#eafaf0", color: "#1f8a3b" } : { background: "#fef3e2", color: "#b54708" }}
                        >
                          {u.status === "inProgress" ? "작업중" : "대기·중단"}
                        </span>
                      )}
                    </td>
                    <td className={`${CELL_TD} text-center`} style={{ fontFamily: NUM_FONT }}>{fmtYmd(u.workingStDate)}</td>
                    <td className={`${CELL_TD} text-right font-bold`} style={{ fontFamily: NUM_FONT }}>{u.stayDays}</td>
                    <td className={`${CELL_TD} text-right text-[#5b6b7c]`} style={{ fontFamily: NUM_FONT }}>{u.idleDays}</td>
                  </tr>
                ))}
                {unitsQ.isSuccess && units.length === 0 && (
                  <tr><td colSpan={6} className="px-3 py-4 text-center text-[12px] text-[#8a99ab]">미종결 호기 없음</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
