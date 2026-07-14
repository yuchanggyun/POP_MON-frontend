// app/(protected)/monit/hed/Hed4kDashboardClient.tsx — 3840×2160 네이티브 (B안 가로 재구성)
"use client";

import { useState } from "react";
import type { BuKey } from "./_lib/types";
import { BU_CONFIG } from "./_lib/constants";
import { fmtInt, fmt1, formatTime } from "./_lib/utils";
import { useHedDashboardQuery } from "./_hooks/useHedDashboardQuery";
import Kpi4kCard from "./_components/fourk/Kpi4kCard";
import Trend4kChart from "./_components/fourk/Trend4kChart";
import Leadtime4kTable from "./_components/fourk/Leadtime4kTable";
import ErrorType4kTable from "./_components/fourk/ErrorType4kTable";
import FitScreen from "./_components/FitScreen";

const THIS_YEAR = new Date().getFullYear();
const YEARS = [THIS_YEAR, THIS_YEAR - 1];

const EMPTY_TREND = Array.from({ length: 12 }, (_, i) => ({
  month: i + 1,
  current: 0,
  previous: 0,
}));

export default function Hed4kDashboardClient({ bu }: { bu: BuKey }) {
  const [year, setYear] = useState(THIS_YEAR);
  const { data, loading, status, error, lastUpdated, refetch } =
    useHedDashboardQuery(bu, year);
  const cfg = BU_CONFIG[bu];
  const kpi = data?.kpi ?? null;

  return (
    <FitScreen baseWidth={3840}>
      <div className="bg-[#0b1526] pb-12 text-slate-100">
        {/* 상단 티일 밴드 — 4K 스케일 */}
        <div className="flex items-center justify-between bg-[#0e4a43] px-12 py-5 shadow-md">
          <span className="text-[38px] font-bold italic tracking-wide text-amber-300">
            HED <span className="text-emerald-200">M</span>onitoring{" "}
            <span className="text-emerald-200">S</span>ystem
          </span>
          <div className="flex items-center gap-6 text-[26px]">
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="rounded-lg border border-emerald-900 bg-[#0b3b35] px-4 py-2 font-semibold text-emerald-100"
              aria-label="기준 연도"
            >
              {YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}년
                </option>
              ))}
            </select>
            <button
              onClick={() => refetch()}
              className="rounded-lg border border-emerald-900 bg-[#0b3b35] px-6 py-2 font-semibold text-emerald-100 hover:bg-[#0d453e]"
            >
              새로고침
            </button>
            <span className="flex items-center gap-3 text-emerald-200">
              <span
                className={`h-4 w-4 rounded-full ${
                  status === "paused"
                    ? "bg-slate-400"
                    : status === "updating"
                      ? "bg-amber-400"
                      : "bg-emerald-400"
                }`}
              />
              {formatTime(lastUpdated)}
            </span>
          </div>
        </div>

        <div className="mx-auto px-12">
          <h1 className="border-b border-slate-600/70 py-8 text-center text-[56px] font-extrabold tracking-tight">
            HED 생산현황 종합 모니터링 – {cfg.label}
          </h1>

          {error && (
            <div className="mt-6 rounded-xl border border-red-800 bg-red-950/50 px-6 py-3 text-[26px] font-semibold text-red-300">
              {error} — 자동 재시도 중
            </div>
          )}
          {!loading && kpi && kpi.shippedUnits === 0 && (
            <div className="mt-6 rounded-xl border border-amber-800 bg-amber-950/40 px-6 py-3 text-[26px] font-semibold text-amber-300">
              {year}년 완성체크(POP 완성 등록) 데이터가 없어 출고·리드타임
              지표가 비어 있습니다
            </div>
          )}

          {/* KPI 카드 6종 */}
          <div className="mt-10 grid grid-cols-6 gap-8">
            <Kpi4kCard
              title="년간 목표 대수 (대)"
              value={fmtInt(kpi?.targetUnits)}
              unit="대"
              accent="#f9e04b"
            />
            <Kpi4kCard
              title="년간 출고 대수 / 달성률(%)"
              value={fmtInt(kpi?.shippedUnits)}
              unit="대"
              accent="#4ade80"
              extra={
                kpi?.achieveRate == null
                  ? null
                  : {
                      value: String(Math.round(kpi.achieveRate)),
                      unit: "%",
                      accent: "#fbbf24",
                    }
              }
            />
            <Kpi4kCard
              title="평균 제조 리드타임"
              value={fmt1(kpi?.avgLeadDays)}
              unit="일"
              accent="#38bdf8"
            />
            <Kpi4kCard
              title="프로세스 효율성"
              value={fmt1(kpi?.completionRate)}
              unit="%"
              accent="#a3e635"
              note="공정 완료율 기준"
            />
            <Kpi4kCard
              title="공정이상 발생건수 (건)"
              value={fmtInt(kpi?.procErrorCount)}
              unit="건"
              accent="#e879f9"
            />
            <Kpi4kCard
              title="누적 투입 공수 (Man-Day)"
              value={fmtInt(kpi?.cumulativeManDays)}
              unit="M/D"
              accent="#fb923c"
            />
          </div>

          {/* 본문: 좌 대형 차트 62% / 우 테이블 적층 38% */}
          <div className="mt-8 flex gap-8" style={{ height: 1400 }}>
            <div className="w-[62%]">
              <Trend4kChart
                data={data?.trend ?? EMPTY_TREND}
                year={year}
                metricLabel="출고대수"
                title="전년 대비 월별 출고현황 추이"
              />
            </div>
            <div className="flex w-[38%] flex-col gap-8">
              <Leadtime4kTable rows={data?.leadtimeWorst ?? []} />
              <ErrorType4kTable rows={data?.procErrorTypes ?? []} />
            </div>
          </div>
        </div>
      </div>
    </FitScreen>
  );
}
