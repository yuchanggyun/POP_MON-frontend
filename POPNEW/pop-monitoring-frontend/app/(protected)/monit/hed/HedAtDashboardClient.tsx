"use client";

import { useState } from "react";
import { fmtInt, fmt1, formatTime } from "./_lib/utils";
import { useAtDashboardQuery } from "./_hooks/useAtDashboardQuery";
import KpiCard from "./_components/KpiCard";
import TrendChart from "./_components/TrendChart";
import LeadtimeWorstTable from "./_components/LeadtimeWorstTable";
import DelayedLotsTable from "./_components/DelayedLotsTable";
import AtLotStatusCard from "./_components/AtLotStatusCard";
import FitScreen from "./_components/FitScreen";

const THIS_YEAR = new Date().getFullYear();
const YEARS = [THIS_YEAR, THIS_YEAR - 1];

const EMPTY_TREND = Array.from({ length: 12 }, (_, i) => ({
  month: i + 1,
  current: 0,
  previous: 0,
}));

interface Props {
  /** 4K 사이니지용 — 1920 설계를 스크롤 없이 화면에 꼭 맞게 자동 확대 */
  fit?: boolean;
}

export default function HedAtDashboardClient({ fit = false }: Props) {
  const [year, setYear] = useState(THIS_YEAR);
  const { data, loading, status, error, lastUpdated, refetch } =
    useAtDashboardQuery(year);
  const kpi = data?.kpi ?? null;

  // 기종별 리드타임: 기존 테이블 재사용 (planDays→stdLeadDays 자리)
  const worstRows = (data?.leadtimeWorst ?? []).map((r) => ({
    modelSeq: r.modelSeq,
    modelName: r.modelName,
    units: r.lots,
    stdLeadDays: r.planDays,
    actLeadDays: r.actDays,
    achieveRate: r.achieveRate,
  }));

  const content = (
    // fit 모드에선 min-h-screen이 원본 높이 측정을 오염시키므로 제외
    <div
      className={`${fit ? "" : "min-h-screen "}bg-[#0b1526] pb-10 text-slate-100`}
    >
      {/* 상단 티을 밴드 */}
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
          HED 생산현황 종합 모니터링 – AT사업부
        </h1>

        {error && (
          <div className="mt-4 rounded-lg border border-red-800 bg-red-950/50 px-4 py-2 text-[13px] font-semibold text-red-300">
            {error} — 자동 재시도 중
          </div>
        )}
        {!loading && kpi && kpi.lotsDone === 0 && (
          <div className="mt-4 rounded-lg border border-amber-800 bg-amber-950/40 px-4 py-2 text-[13px] font-semibold text-amber-300">
            {year}년 완료 로트(계획수량 충족)가 없어 생산수량·리드타임 지표가
            비어 있습니다
          </div>
        )}

        {/* KPI 카드 6종 — 로트 생산 치환 (spec §3) */}
        <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
          <KpiCard
            title="년간 계획수량 (개)"
            value={fmtInt(kpi?.planQty)}
            unit="개"
            accent="#f9e04b"
            note="MPS 계획수량(ProdQty) 합"
          />
          <KpiCard
            title="년간 생산수량 / 달성률(%)"
            value={fmtInt(kpi?.doneQty)}
            unit="개"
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
            note="완료 로트 완성수량(병목공정 기준)"
          />
          <AtLotStatusCard
            done={kpi?.lotsDone}
            active={kpi?.lotsActive}
            waiting={kpi?.lotsWaiting}
          />
          <KpiCard
            title="평균 로트 리드타임"
            value={fmt1(kpi?.avgLotLeadDays)}
            unit="일"
            accent="#38bdf8"
            note="완료 로트 실적 시작~종료"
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

        {/* 월별 생산수량 추이 */}
        <div className="mt-5">
          <TrendChart
            data={data?.trend ?? EMPTY_TREND}
            year={year}
            metricLabel="생산수량(개)"
            title="전년 대비 월별 생산수량 추이"
          />
          <div className="mt-1 text-right text-[11px] text-slate-500">
            ※ 2025년 실적은 POP 가동(2025-07) 이후분 · 완성수량은 로트 완료 시
            마지막 실적월에 귀속
          </div>
        </div>

        {/* Worst 5 테이블 2종 */}
        <div className="mt-5 grid gap-5 xl:grid-cols-2">
          <LeadtimeWorstTable
            rows={worstRows}
            stdLabel="계획 LT"
            emptyText="당해연도 완료 로트가 없습니다"
          />
          <DelayedLotsTable rows={data?.delayedLots ?? []} />
        </div>
      </div>
    </div>
  );

  return fit ? <FitScreen>{content}</FitScreen> : content;
}
