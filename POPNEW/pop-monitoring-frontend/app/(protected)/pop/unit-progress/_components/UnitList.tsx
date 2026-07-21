"use client";
import { useMemo, useState } from "react";
import { barColor, CARD_CLS, CARD_HD_CLS, CARD_TITLE_CLS, RISK_META } from "../_lib/ui";
import type { UnitItem } from "../_lib/api";

interface Props {
  units: UnitItem[];
  selected: number | null;
  loading: boolean;
  onSelect: (prodPlanSeq: number) => void;
}

const RISK_ORDER = ["위험", "보통", "높음", "판정불가"] as const;

/** 납기 예측 뱃지 — 높음(정상)은 무표기(소음 억제, AT plans 관용구) */
function RiskBadge({ u }: { u: UnitItem }) {
  if (!u.risk || u.risk === "높음") return null;
  const meta = RISK_META[u.risk] ?? RISK_META["판정불가"];
  const detail =
    u.shipDate && u.remainDays != null
      ? `출하예정 ${u.shipDate} · 잔여 ${u.remainDays}일 · 남은표준 ${u.remainStdDays ?? 0}일`
      : "출하예정일 미확정";
  return (
    <span
      title={detail}
      className="rounded px-1 py-px text-[9.5px] font-bold"
      style={{ backgroundColor: meta.bg, color: meta.fg }}
    >
      {u.risk}
    </span>
  );
}

export default function UnitList({ units, selected, loading, onSelect }: Props) {
  const [riskFilter, setRiskFilter] = useState<string | null>(null);
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const u of units) if (u.risk) m[u.risk] = (m[u.risk] ?? 0) + 1;
    return m;
  }, [units]);
  const hasRisk = Object.keys(counts).length > 0;
  const shown = riskFilter ? units.filter((u) => u.risk === riskFilter) : units;

  return (
    <div className={`${CARD_CLS} w-[290px] shrink-0 self-start`}>
      <div className={CARD_HD_CLS}>
        <span className={CARD_TITLE_CLS}>호기 리스트</span>
        <span className="ml-auto rounded-full bg-[#eef4ff] px-2 py-0.5 text-[11px] font-bold text-[#2456c7]">
          {shown.length}
        </span>
      </div>
      {hasRisk && (
        <div className="flex flex-wrap gap-1 border-b border-[#eef1f5] px-2 py-1.5">
          {RISK_ORDER.filter((r) => counts[r]).map((r) => {
            const meta = RISK_META[r];
            const active = riskFilter === r;
            return (
              <button
                key={r}
                onClick={() => setRiskFilter(active ? null : r)}
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition ${
                  active ? "ring-1 ring-offset-1" : "opacity-80 hover:opacity-100"
                }`}
                style={{ backgroundColor: meta.bg, color: meta.fg }}
                title="납기 예측 판정 필터 (재클릭 해제)"
              >
                {r} {counts[r]}
              </button>
            );
          })}
        </div>
      )}
      <div className="max-h-[75vh] overflow-y-auto p-2">
        {loading && (
          <div className="p-6 text-center text-[12px] text-[#98a3b3]">조회 중…</div>
        )}
        {!loading && shown.length === 0 && (
          <div className="p-6 text-center text-[12px] text-[#98a3b3]">
            {units.length === 0 ? "해당 월 작업실적 호기가 없습니다." : "해당 판정 호기가 없습니다."}
          </div>
        )}
        {!loading &&
          shown.map((u) => (
            <button
              key={u.prodPlanSeq}
              onClick={() => onSelect(u.prodPlanSeq)}
              className={`mb-1.5 block w-full rounded-lg border px-3 py-2 text-left transition ${
                selected === u.prodPlanSeq
                  ? "border-[#3b82f6] bg-[#eef4ff]"
                  : "border-[#eef1f5] bg-white hover:bg-[#f7f9fc]"
              }`}
            >
              <div className="flex items-baseline justify-between">
                <span className="text-[12.5px] font-extrabold text-[#26324a]">
                  <span className="mr-1.5 text-[10px] font-bold text-[#b7c0cd]">
                    {String(u.qno).padStart(2, "0")}
                  </span>
                  {u.modelName || `기종 ${u.modelSeq}`} #{u.serialNo}
                </span>
                <span className="text-[12px] font-extrabold" style={{ color: barColor(u.progressPct) }}>
                  {u.progressPct}%
                </span>
              </div>
              <div className="mt-0.5 flex items-center justify-between text-[10.5px] text-[#98a3b3]">
                <span>
                  {u.prodPlanNo} · 공정 {u.doneProcs}/{u.totalProcs}
                </span>
                <RiskBadge u={u} />
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#eef1f5]">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${u.progressPct}%`, backgroundColor: barColor(u.progressPct) }}
                />
              </div>
            </button>
          ))}
      </div>
    </div>
  );
}
