// app/(protected)/monit/hed/HedDashboardClient.tsx
"use client";

import { useState } from "react";
import type { BuKey } from "./_lib/types";
import { BU_CONFIG } from "./_lib/constants";
import { fmtInt, fmt1, formatTime } from "./_lib/utils";
import { useHedDashboardQuery } from "./_hooks/useHedDashboardQuery";
import KpiCard from "./_components/KpiCard";
import TrendChart from "./_components/TrendChart";
import LeadtimeWorstTable from "./_components/LeadtimeWorstTable";
import ErrorTypeTable from "./_components/ErrorTypeTable";
import FitScreen from "./_components/FitScreen";

const THIS_YEAR = new Date().getFullYear();
const YEARS = [THIS_YEAR, THIS_YEAR - 1];

const EMPTY_TREND = Array.from({ length: 12 }, (_, i) => ({
  month: i + 1,
  current: 0,
  previous: 0,
}));

interface Props {
  bu: BuKey;
  /** 4K 사이니지용 — 1920 설계를 스크롤 없이 화면에 꼭 맞게 자동 확대 */
  fit?: boolean;
}

export default function HedDashboardClient({ bu, fit = false }: Props) {
  const [year, setYear] = useState(THIS_YEAR);
  const { data, loading, status, error, lastUpdated, refetch } =
    useHedDashboardQuery(bu, year);
  const cfg = BU_CONFIG[bu];
  const kpi = data?.kpi ?? null;

  const content = (
    // fit 모드에선 min-h-screen이 원본 높이 측정을 오염시키므로 제외
    <div
      className={`${fit ? "" : "min-h-screen "}bg-[#0b1526] pb-10 text-slate-100`}
    >
      {/* 상단 티일 밴드 */}
      <div className="flex items-center justify-between bg-[#0e4a43] px-6 py-3 shadow-md">
        <span className="text-[19px] font-bold italic tracking-wide text-amber-300">
          HED <span className="text-emerald-200">M</span>onitoring{" "}
          <span className="text-emerald-200">S</span>ystem
        </span>
        <div className="flex items-center gap-3 text-[13px]">
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="rounded border border-emerald-900 bg-[#0b3b35] px-2 py-1 font-semibold text-emerald-100"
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
            className="rounded border border-emerald-900 bg-[#0b3b35] px-3 py-1 font-semibold text-emerald-100 hover:bg-[#0d453e]"
          >
            새로고침
          </button>
          <span className="flex items-center gap-1.5 text-emerald-200">
            <span
              className={`h-2 w-2 rounded-full ${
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

      <div className="mx-auto max-w-[1760px] px-6">
        <h1 className="border-b border-slate-600/70 py-5 text-center text-[30px] font-extrabold tracking-tight">
          HED 생산현황 종합 모니터링 – {cfg.label}
        </h1>

        {error && (
          <div className="mt-4 rounded-lg border border-red-800 bg-red-950/50 px-4 py-2 text-[13px] font-semibold text-red-300">
            {error} — 자동 재시도 중
          </div>
        )}
        {!loading && kpi && kpi.shippedUnits === 0 && (
          <div className="mt-4 rounded-lg border border-amber-800 bg-amber-950/40 px-4 py-2 text-[13px] font-semibold text-amber-300">
            {year}년 완성체크(POP 완성 등록) 데이터가 없어 출고·리드타임
            지표가 비어 있습니다
          </div>
        )}

        {/* KPI 카드 6종 */}
        <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
          <KpiCard
            title="년간 목표 대수 (대)"
            value={fmtInt(kpi?.targetUnits)}
            unit="대"
            accent="#f9e04b"
          />
          <KpiCard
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
          <KpiCard
            title="평균 제조 리드타임"
            value={fmt1(kpi?.avgLeadDays)}
            unit="일"
            accent="#38bdf8"
          />
          <KpiCard
            title="프로세스 효율성"
            value={fmt1(kpi?.completionRate)}
            unit="%"
            accent="#a3e635"
            note="공정 완료율 기준"
          />
          <KpiCard
            title="공정이상 발생건수 (건)"
            value={fmtInt(kpi?.procErrorCount)}
            unit="건"
            accent="#e879f9"
          />
          <KpiCard
            title="누적 투입 공수 (Man-Day)"
            value={fmtInt(kpi?.cumulativeManDays)}
            unit="M/D"
            accent="#fb923c"
          />
        </div>

        {/* 월별 추이 */}
        <div className="mt-5">
          <TrendChart data={data?.trend ?? EMPTY_TREND} year={year} />
        </div>

        {/* Worst 5 테이블 2종 */}
        <div className="mt-5 grid gap-5 xl:grid-cols-2">
          <LeadtimeWorstTable rows={data?.leadtimeWorst ?? []} />
          <ErrorTypeTable rows={data?.procErrorTypes ?? []} />
        </div>
      </div>
    </div>
  );

  return fit ? <FitScreen>{content}</FitScreen> : content;
}
