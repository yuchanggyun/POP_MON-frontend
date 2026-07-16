// app/(protected)/pop/lead-time/Client.tsx
// POP 제조리드타임 분석 — 완성확인(ChkInfo) 기반 정밀 리드타임 (조회 전용)
// 리드타임 = 첫 작업 시작일 → 완성확인일. 커버리지: CP 안정 / FE·AT 완성체크 미적재
// (2026-07-14 실측 — 미적재 사업장은 배너로 정직 표기, 적재 시작 시 자동 확충)
// 디자인: speed/delays "관제실 라이트" 팔레트 계승

"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  fetchLeadTimeAnalysis,
  type LeadTimeUnit,
} from "./_lib/leadTimeApi";

const INK = "#16222f";
const LINE = "#d8e0e9";
const ZEBRA_BG = "#f2f7fc";
const NUM_FONT = "Bahnschrift, 'Segoe UI', Pretendard, sans-serif";
const HEADER_TH =
  "border border-[#c9d4e0] bg-[#eef3f8] px-2 py-1 text-center text-[11.5px] font-bold text-[#33445a] whitespace-nowrap";
const CELL_TD = "border border-[#e1e8f0] px-2 py-[3px] text-[12.5px]";
const SEG_BTN = (active: boolean) =>
  `h-[30px] rounded-[3px] px-3 text-[13px] font-bold transition-colors ${
    active
      ? "bg-[#1e5fb4] text-white shadow-[0_1px_3px_rgba(30,95,180,0.35)]"
      : "bg-white text-[#44546b] border border-[#c3cedb] hover:bg-[#f2f7fc]"
  }`;

const FACT_UNITS = [
  { value: 2, label: "CPT" },
  { value: 3, label: "특장" },
  { value: 4, label: "AT" },
];
const MONTH_OPTIONS = [3, 6, 12, 24];
/** 이 이하면 완성확인 미적재 사업장으로 간주해 커버리지 배너 표시 */
const COVERAGE_MIN_UNITS = 5;

const fmtYmd = (v: string): string =>
  /^\d{8}$/.test(v) ? `${v.slice(2, 4)}.${v.slice(4, 6)}.${v.slice(6, 8)}` : v || "-";

const fmtYm = (v: string): string =>
  /^\d{6}$/.test(v) ? `${v.slice(2, 4)}.${v.slice(4, 6)}` : v;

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

/** 계획 대비 편차 셀 색 — 초과(양수) 빨강 / 이내 초록 */
const gapTone = (gap: number | null): string =>
  gap == null ? "#5b6b7c" : gap > 0 ? "#b42318" : "#1e7f4f";

const median = (sorted: number[]): number =>
  sorted.length === 0 ? 0 : sorted[Math.max(1, Math.ceil(sorted.length / 2)) - 1];

export default function LeadTimeClient() {
  const searchParams = useSearchParams();
  const apiBase = searchParams.get("apiBase");

  const [factUnit, setFactUnit] = useState(2); // 완성확인 안정 적재 = CPT
  const [months, setMonths] = useState(12);

  const analysisQ = useQuery({
    queryKey: ["leadTime", factUnit, months, apiBase],
    queryFn: () => fetchLeadTimeAnalysis({ factUnit, months }, apiBase),
  });

  const data = analysisQ.data;
  const basis = data?.completionBasis ?? "chkinfo";
  const isGoodIn = basis === "goodin";
  // 완성일 컬럼 헤더 — goodin이면 '생산입고일'
  const completeColLabel = isGoodIn ? "생산입고일" : "완성일";
  const units = useMemo(() => data?.units ?? [], [data?.units]);

  const overall = useMemo(() => {
    const days = units.map((u) => u.actualDays).sort((a, b) => a - b);
    const avg = days.length
      ? Math.round((days.reduce((s, n) => s + n, 0) / days.length) * 10) / 10
      : 0;
    const planned = units
      .map((u) => u.plannedDays)
      .filter((d): d is number => d != null);
    const avgPlanned = planned.length
      ? Math.round((planned.reduce((s, n) => s + n, 0) / planned.length) * 10) / 10
      : null;
    return {
      avg,
      median: median(days),
      max: days.length ? days[days.length - 1] : 0,
      gap: avgPlanned == null ? null : Math.round((avg - avgPlanned) * 10) / 10,
    };
  }, [units]);

  const maxModelAvg = useMemo(
    () => Math.max(1, ...(data?.models ?? []).map((m) => m.avgDays)),
    [data?.models],
  );
  const maxTrendAvg = useMemo(
    () => Math.max(1, ...(data?.trend ?? []).map((t) => t.avgDays)),
    [data?.trend],
  );

  const lowCoverage = !!data && data.completedUnits < COVERAGE_MIN_UNITS;

  return (
    <div className="min-h-screen bg-[#f6f8fb] text-slate-900">
      {/* 잉크 네이비 밴드 */}
      <div className="px-5 py-3" style={{ background: INK }}>
        <div className="flex items-baseline gap-3">
          <h1 className="text-[19px] font-black tracking-tight text-white">
            제조리드타임 분석
          </h1>
          <span className="text-[12px] text-slate-300">
            첫 작업 시작 → {isGoodIn ? "생산입고" : "완성확인(완료체크)"} · {completeColLabel} 기준 기간 필터
          </span>
          <a
            href="/pop/speed"
            className="ml-auto text-[12px] text-slate-300 underline-offset-2 hover:text-white hover:underline"
          >
            생산속도 분석 →
          </a>
        </div>
      </div>

      {/* 필터 바 */}
      <div
        className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b bg-white px-5 py-2.5"
        style={{ borderColor: LINE }}
      >
        <div className="flex items-center gap-1.5">
          {FACT_UNITS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setFactUnit(f.value)}
              className={SEG_BTN(f.value === factUnit)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          {MONTH_OPTIONS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMonths(m)}
              className={SEG_BTN(m === months)}
            >
              {m}개월
            </button>
          ))}
        </div>
        <button
          type="button"
          className="ml-auto h-[30px] rounded-[3px] border border-[#c3cedb] bg-white px-3 text-[12px] font-bold text-[#33445a] hover:bg-[#eef3f8]"
          onClick={() => analysisQ.refetch()}
        >
          새로고침
        </button>
      </div>

      {/* 요약 스탯 */}
      <div className="flex flex-wrap items-center gap-5 px-5 py-2.5 text-[13px]">
        <span>
          완성 호기{" "}
          <b className="text-[16px]" style={{ fontFamily: NUM_FONT }}>
            {data?.completedUnits ?? 0}
          </b>{" "}
          대
        </span>
        <span>
          평균{" "}
          <b className="text-[16px]" style={{ fontFamily: NUM_FONT }}>
            {overall.avg}
          </b>{" "}
          일
        </span>
        <span>
          중앙값{" "}
          <b className="text-[16px]" style={{ fontFamily: NUM_FONT }}>
            {overall.median}
          </b>{" "}
          일
        </span>
        <span>
          최장{" "}
          <b className="text-[16px] text-[#b42318]" style={{ fontFamily: NUM_FONT }}>
            {overall.max}
          </b>{" "}
          일
        </span>
        {overall.gap != null && (
          <span>
            계획 대비{" "}
            <b
              className="text-[16px]"
              style={{ fontFamily: NUM_FONT, color: gapTone(overall.gap) }}
            >
              {overall.gap > 0 ? `+${overall.gap}` : overall.gap}
            </b>{" "}
            일
          </span>
        )}
        {!!data && data.excludedNegative > 0 && (
          <span className="text-[11.5px] text-[#5b6b7c]">
            음수 리드타임 {data.excludedNegative}건 제외(데이터 결함)
          </span>
        )}
        <span className="ml-auto text-[11.5px] text-[#5b6b7c]">
          {analysisQ.isFetching
            ? "조회 중…"
            : analysisQ.isError
              ? "조회 오류 — 새로고침으로 재시도"
              : data
                ? `${completeColLabel} ${fmtYmd(data.fromYmd)} 이후`
                : ""}
        </span>
      </div>

      {/* 완성 기준 배너 — 사업장별 정의가 다름을 명시 */}
      {data && (
        <div className="mx-5 mb-2 rounded-[4px] border border-[#cfe0f2] bg-[#f2f8ff] px-4 py-2 text-[12.5px] text-[#274b73]">
          {isGoodIn ? (
            <>
              이 사업장은 완성확인(완료체크) 미적재로 <b>생산입고일</b>을 완성
              시점으로 사용합니다. 기준이 달라 <b>사업장 간 직접 비교는 주의</b>가
              필요합니다.
            </>
          ) : (
            <>
              이 사업장은 <b>완성확인(완료체크)</b> 데이터를 완성 시점으로
              사용합니다.
            </>
          )}
        </div>
      )}

      {/* 커버리지 배너 (FE/AT 완성체크 미적재) */}
      {lowCoverage && !analysisQ.isFetching && (
        <div className="mx-5 mb-2 rounded-[4px] border border-[#f0d9a8] bg-[#fdf6e3] px-4 py-2.5 text-[13px] text-[#7a5c1e]">
          {isGoodIn ? (
            <>
              이 사업장은 기간 내 <b>생산입고 기록이 부족</b>합니다 (완성 호기{" "}
              {data?.completedUnits ?? 0}대). 생산입고가 쌓이면 자동으로 채워집니다.
            </>
          ) : (
            <>
              이 사업장은 POP <b>완성확인(완료체크) 데이터가 미적재</b>되어 정밀
              리드타임 산출 모수가 부족합니다 (기간 내 {data?.completedUnits ?? 0}대).
              현장에서 완료체크 적재가 시작되면 자동으로 채워집니다.
            </>
          )}
        </div>
      )}

      {analysisQ.isLoading ? (
        <div className="px-5 py-16 text-center text-[14px] text-[#5b6b7c]">
          리드타임 집계 중입니다…
        </div>
      ) : units.length === 0 ? (
        <div className="px-5 py-16 text-center text-[14px] text-[#5b6b7c]">
          기간 내 완성 호기가 없습니다.
        </div>
      ) : (
        <div className="grid gap-4 px-5 pb-8 xl:grid-cols-2">
          {/* 기종별 요약 */}
          <section>
            <h2 className="mb-1.5 text-[13px] font-black tracking-tight text-[#33445a]">
              기종별 리드타임
            </h2>
            <div className="max-h-[420px] overflow-y-auto">
              <table className="w-full border-collapse bg-white">
                <thead className="sticky top-0">
                  <tr>
                    <th className={HEADER_TH}>기종</th>
                    <th className={HEADER_TH}>호기</th>
                    <th className={HEADER_TH}>평균(일)</th>
                    <th className={HEADER_TH}></th>
                    <th className={HEADER_TH}>중앙값</th>
                    <th className={HEADER_TH}>P90</th>
                    <th className={HEADER_TH}>최대</th>
                    <th className={HEADER_TH}>계획</th>
                    <th className={HEADER_TH}>편차</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.models ?? []).map((m, i) => (
                    <tr
                      key={m.modelSeq}
                      style={{ background: i % 2 === 1 ? ZEBRA_BG : "white" }}
                    >
                      <td className={`${CELL_TD} font-bold`}>{m.modelName || m.modelSeq}</td>
                      <td className={`${CELL_TD} text-right`} style={{ fontFamily: NUM_FONT }}>
                        {m.units}
                      </td>
                      <td className={`${CELL_TD} text-right font-black`} style={{ fontFamily: NUM_FONT }}>
                        {m.avgDays}
                      </td>
                      <td className={`${CELL_TD} w-[170px]`}>
                        <HBar ratio={m.avgDays / maxModelAvg} color="#1e5fb4" />
                      </td>
                      <td className={`${CELL_TD} text-right`} style={{ fontFamily: NUM_FONT }}>
                        {m.medianDays}
                      </td>
                      <td className={`${CELL_TD} text-right`} style={{ fontFamily: NUM_FONT }}>
                        {m.p90Days}
                      </td>
                      <td className={`${CELL_TD} text-right`} style={{ fontFamily: NUM_FONT }}>
                        {m.maxDays}
                      </td>
                      <td className={`${CELL_TD} text-right text-[#5b6b7c]`} style={{ fontFamily: NUM_FONT }}>
                        {m.avgPlannedDays ?? "-"}
                      </td>
                      <td
                        className={`${CELL_TD} text-right font-bold`}
                        style={{ fontFamily: NUM_FONT, color: gapTone(m.avgGapDays) }}
                      >
                        {m.avgGapDays == null
                          ? "-"
                          : m.avgGapDays > 0
                            ? `+${m.avgGapDays}`
                            : m.avgGapDays}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 월별 추이 */}
          <section>
            <h2 className="mb-1.5 text-[13px] font-black tracking-tight text-[#33445a]">
              월별 평균 리드타임 추이 ({isGoodIn ? "입고월" : "완성월"} 기준)
            </h2>
            <table className="w-full border-collapse bg-white">
              <thead>
                <tr>
                  <th className={HEADER_TH}>{isGoodIn ? "입고월" : "완성월"}</th>
                  <th className={HEADER_TH}>호기</th>
                  <th className={HEADER_TH}>평균(일)</th>
                  <th className={HEADER_TH}></th>
                  <th className={HEADER_TH}>중앙값</th>
                </tr>
              </thead>
              <tbody>
                {(data?.trend ?? []).map((t, i) => (
                  <tr key={t.ym} style={{ background: i % 2 === 1 ? ZEBRA_BG : "white" }}>
                    <td className={`${CELL_TD} text-center font-bold`} style={{ fontFamily: NUM_FONT }}>
                      {fmtYm(t.ym)}
                    </td>
                    <td className={`${CELL_TD} text-right`} style={{ fontFamily: NUM_FONT }}>
                      {t.units}
                    </td>
                    <td className={`${CELL_TD} text-right font-black`} style={{ fontFamily: NUM_FONT }}>
                      {t.avgDays}
                    </td>
                    <td className={`${CELL_TD} w-[170px]`}>
                      <HBar ratio={t.avgDays / maxTrendAvg} color="#2f855a" />
                    </td>
                    <td className={`${CELL_TD} text-right`} style={{ fontFamily: NUM_FONT }}>
                      {t.medianDays}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* 완성 호기 리스트 */}
          <section className="xl:col-span-2">
            <h2 className="mb-1.5 text-[13px] font-black tracking-tight text-[#33445a]">
              완성 호기 ({units.length}대 · {completeColLabel} 내림차순)
            </h2>
            <div className="max-h-[360px] overflow-y-auto">
              <table className="w-full border-collapse bg-white">
                <thead className="sticky top-0">
                  <tr>
                    <th className={HEADER_TH}>호기</th>
                    <th className={HEADER_TH}>기종</th>
                    <th className={HEADER_TH}>시작</th>
                    <th className={HEADER_TH}>{isGoodIn ? "입고" : "완성"}</th>
                    <th className={HEADER_TH}>실 리드타임</th>
                    <th className={HEADER_TH}>계획</th>
                    <th className={HEADER_TH}>편차</th>
                  </tr>
                </thead>
                <tbody>
                  {units.map((u: LeadTimeUnit, i: number) => {
                    const gap = u.plannedDays == null ? null : u.actualDays - u.plannedDays;
                    return (
                      <tr
                        key={u.prodPlanSeq}
                        style={{ background: i % 2 === 1 ? ZEBRA_BG : "white" }}
                      >
                        <td className={`${CELL_TD} font-bold`} style={{ fontFamily: NUM_FONT }}>
                          {u.serialNo}
                        </td>
                        <td className={CELL_TD}>{u.modelName || u.modelSeq}</td>
                        <td className={`${CELL_TD} text-center`} style={{ fontFamily: NUM_FONT }}>
                          {fmtYmd(u.startDate)}
                        </td>
                        <td className={`${CELL_TD} text-center`} style={{ fontFamily: NUM_FONT }}>
                          {fmtYmd(u.completeDate)}
                        </td>
                        <td className={`${CELL_TD} text-right font-black`} style={{ fontFamily: NUM_FONT }}>
                          {u.actualDays}일
                        </td>
                        <td className={`${CELL_TD} text-right text-[#5b6b7c]`} style={{ fontFamily: NUM_FONT }}>
                          {u.plannedDays == null ? "-" : `${u.plannedDays}일`}
                        </td>
                        <td
                          className={`${CELL_TD} text-right font-bold`}
                          style={{ fontFamily: NUM_FONT, color: gapTone(gap) }}
                        >
                          {gap == null ? "-" : gap > 0 ? `+${gap}` : gap}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
