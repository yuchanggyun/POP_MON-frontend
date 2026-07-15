// app/(protected)/monit/hed/workers/_components/GapTab.tsx — 탭2 시간 누락 현황
"use client";

import { useMemo, useState } from "react";
import { useTimeGapQuery } from "../_hooks/useTimeGapQuery";
import type { TimeGapParams } from "../_lib/gapApi";
import type { BuKey } from "../_lib/types";
import GapFilterBar from "./GapFilterBar";
import GapSummaryCards from "./GapSummaryCards";
import GapGrid from "./GapGrid";

const ymd = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}${m}${day}`;
};

export default function GapTab() {
  const today = useMemo(() => ymd(new Date()), []);
  const [bu, setBu] = useState<BuKey>("fe");
  const [date, setDate] = useState<string>(today);
  const [params, setParams] = useState<TimeGapParams | null>(() => ({
    bu: "fe",
    date: ymd(new Date()),
  }));
  const [showDormant, setShowDormant] = useState(false);

  const { data, loading, error } = useTimeGapQuery(params);

  const activeRows = useMemo(
    () => (data?.rows ?? []).filter((r) => r.active),
    [data],
  );
  const dormantRows = useMemo(
    () => (data?.rows ?? []).filter((r) => !r.active),
    [data],
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-end">
        {data && (
          <span className="text-xs text-ink-muted">
            {data.date} · 등록 {data.summary.registeredCount}/{data.summary.rosterCount}명
          </span>
        )}
      </div>
      <GapFilterBar
        bu={bu}
        date={date}
        maxDate={today}
        loading={loading}
        onBu={setBu}
        onDate={setDate}
        onSearch={() => setParams({ bu, date })}
      />
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {data?.flags.nonWorkingDay && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
          해당일 실적이 없습니다 — 비근무일로 추정되어 누락 판정을 하지 않았습니다.
        </div>
      )}
      {data?.flags.lowActivity && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
          부분 가동 — 등록 {data.summary.registeredCount}/{data.summary.rosterCount}명(40% 미만)으로
          특근·휴일일 수 있습니다. 아래 누락 판정은 참고용으로 확인하세요.
        </div>
      )}
      {data && <GapSummaryCards summary={data.summary} />}
      {data && !data.flags.nonWorkingDay && (
        <GapGrid
          rows={activeRows}
          title="시간 누락 현황 (활성 인원)"
          emptyText="누락 인원이 없습니다"
          loading={loading}
        />
      )}
      {data && dormantRows.length > 0 && (
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => setShowDormant((v) => !v)}
            className="self-start rounded-lg border border-line bg-surface px-4 py-2 text-sm text-ink-muted shadow-sm hover:bg-surface-2"
          >
            장기 미사용 {dormantRows.length}명 · 최근 30일 실적 0건(POP 비대상 추정){" "}
            {showDormant ? "▲ 접기" : "▼ 펼치기"}
          </button>
          {showDormant && (
            <GapGrid
              rows={dormantRows}
              title="장기 미사용 인원"
              emptyText="없습니다"
              loading={false}
              dormant
            />
          )}
        </div>
      )}
    </div>
  );
}
