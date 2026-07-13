// app/(protected)/pop/proc-error/Client.tsx
// POP 공정이상(이상발생현황) 대시보드 — A안 소프트 카드. 조회 전용.
// 스펙: docs/superpowers/specs/2026-07-13-pop-proc-error-dashboard-design.md §3
// 데이터: evdm_SPDPOPProcErrorListQuery(원SP EXEC) + 부서 처리상태 인라인 조회 (백엔드 조립).

"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchProcErrorDashboard } from "./_lib/api";
import { CARD_CLS, CARD_CNT_CLS, CARD_HD_CLS, CARD_SUB_CLS, CARD_TITLE_CLS } from "./_lib/ui";
import { DistCards } from "./_components/DistCards";
import { ErrorTable } from "./_components/ErrorTable";

type PeriodKey = "all" | "30" | "90";
const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: "all", label: "전체" },
  { key: "90", label: "최근 90일" },
  { key: "30", label: "최근 30일" },
];

function fromParam(period: PeriodKey): string | undefined {
  if (period === "all") return undefined;
  const d = new Date();
  d.setDate(d.getDate() - Number(period));
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}${mm}${dd}`;
}

const SEG_WRAP = "flex rounded-lg bg-[#eef2f8] p-0.5";
const segBtn = (active: boolean) =>
  `rounded-md px-3 py-1.5 text-[12px] transition ${
    active
      ? "bg-white font-extrabold text-[#2456c7] shadow-[0_1px_3px_rgba(20,40,80,0.1)]"
      : "font-semibold text-[#5a6b82]"
  }`;

function Kpi({ label, value, tone }: { label: string; value: string; tone?: "red" | "dim" }) {
  const color =
    tone === "red" ? "text-[#c0392b]" : tone === "dim" ? "text-[#8a94a6]" : "text-[#1b2942]";
  return (
    <div className={`${CARD_CLS} flex min-w-[120px] flex-1 flex-col gap-0.5 px-4 py-2.5`}>
      <span className="text-[11px] font-bold text-[#98a3b3]">{label}</span>
      <span className={`text-[22px] font-extrabold leading-tight ${color}`}>{value}</span>
    </div>
  );
}

export default function ProcErrorClient() {
  // ?apiBase= 진단용 오버라이드 (jegwan 관용구)
  const [apiBase] = useState<string | null>(() =>
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("apiBase")
      : null,
  );

  const [factUnit, setFactUnit] = useState(0); // 0=전체, -1=미연결
  const [period, setPeriod] = useState<PeriodKey>("all");
  const [stopType, setStopType] = useState(0); // 표 필터 (0=전체)

  const query = useQuery({
    queryKey: ["procErrorDashboard", factUnit, period, apiBase],
    queryFn: () =>
      fetchProcErrorDashboard({ factUnit, from: fromParam(period) }, apiBase),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const data = query.data;

  const tableRows = useMemo(() => {
    const rows = data?.rows ?? [];
    return stopType ? rows.filter((r) => r.stopType === stopType) : rows;
  }, [data, stopType]);

  return (
    <div className="flex h-screen flex-col gap-2.5 bg-[#F5F7FA] p-2.5">
      <header className="flex shrink-0 items-center gap-3 rounded-xl border border-[#e9edf3] bg-white px-4 py-3 shadow-[0_2px_10px_rgba(20,40,80,0.05)]">
        <span className="h-5 w-1 rounded bg-gradient-to-b from-[#e0592e] to-[#c0392b]" />
        <h1 className="text-[15px] font-extrabold text-[#1b2942]">POP 공정이상 대시보드</h1>
        <span className="ml-auto text-[11px] text-[#98a3b3]">
          {data?.summary.lastStopDate ? `최종 발생 ${data.summary.lastStopDate}` : ""}
          {query.isFetching ? " · 조회 중…" : ""}
          {query.isError ? " · 조회 실패 — 백엔드(:3003) 상태를 확인하세요" : ""}
        </span>
      </header>

      {/* KPI 스트립 */}
      <div className="flex shrink-0 flex-wrap gap-2.5">
        <Kpi label="미결" value={String(data?.summary.open ?? "-")} tone="red" />
        <Kpi label="전체 발생" value={String(data?.summary.total ?? "-")} />
        <Kpi
          label="처리율"
          value={data ? `${Math.round(data.summary.processRate * 100)}%` : "-"}
          tone={data && data.summary.processRate === 0 ? "red" : undefined}
        />
        <Kpi
          label="접수 기록"
          value={String(data?.summary.receivedCnt ?? "-")}
          tone={data && data.summary.receivedCnt === 0 ? "dim" : undefined}
        />
        <Kpi
          label="최장 경과"
          value={data?.summary.maxAgingDays != null ? `${data.summary.maxAgingDays}일` : "-"}
          tone="red"
        />
      </div>

      {/* 필터: 사업장 세그먼트 + 기간 */}
      <section className="flex shrink-0 flex-wrap items-center gap-2.5 rounded-xl border border-[#e9edf3] bg-white px-3 py-2 shadow-[0_2px_10px_rgba(20,40,80,0.05)]">
        <span className="shrink-0 text-[12px] font-bold text-[#5a6b82]">생산사업장</span>
        <span className={SEG_WRAP}>
          <button type="button" onClick={() => setFactUnit(0)} className={segBtn(factUnit === 0)}>
            전체
          </button>
          {(data?.factUnits ?? []).map((f) => (
            <button
              key={f.factUnit}
              type="button"
              onClick={() => setFactUnit(f.factUnit)}
              className={segBtn(f.factUnit === factUnit)}
            >
              {f.factUnitName} <span className="opacity-60">{f.cnt}</span>
            </button>
          ))}
        </span>

        <span className="shrink-0 text-[12px] font-bold text-[#5a6b82]">기간</span>
        <span className={SEG_WRAP}>
          {PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setPeriod(p.key)}
              className={segBtn(p.key === period)}
            >
              {p.label}
            </button>
          ))}
        </span>

        <span className="ml-auto text-[11px] text-[#98a3b3]">
          발생일 기준 · 처리정보 입력 화면(2003813)은 ERP 보류 상태 — 현황 조회 전용
        </span>
      </section>

      {/* 분포 카드 */}
      {data ? <DistCards data={data} /> : null}

      {/* 목록 */}
      <section className={`${CARD_CLS} flex min-h-0 flex-1 flex-col`}>
        <div className={CARD_HD_CLS}>
          <h2 className={CARD_TITLE_CLS}>공정이상 목록</h2>
          <span className={CARD_CNT_CLS}>{tableRows.length}</span>
          <span className={SEG_WRAP}>
            <button type="button" onClick={() => setStopType(0)} className={segBtn(stopType === 0)}>
              전체
            </button>
            {(data?.byStopType ?? []).map((s) => (
              <button
                key={s.stopType}
                type="button"
                onClick={() => setStopType(s.stopType)}
                className={segBtn(s.stopType === stopType)}
              >
                {s.name} <span className="opacity-60">{s.cnt}</span>
              </button>
            ))}
          </span>
          <span className={CARD_SUB_CLS}>행 클릭 → 관련부서 처리상태</span>
        </div>
        {query.isPending ? (
          <p className="px-4 py-6 text-[12px] text-[#98a3b3]">불러오는 중…</p>
        ) : (
          <ErrorTable rows={tableRows} />
        )}
      </section>
    </div>
  );
}
