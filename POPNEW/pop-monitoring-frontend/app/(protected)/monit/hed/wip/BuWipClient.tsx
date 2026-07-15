// app/(protected)/monit/hed/wip/BuWipClient.tsx — 사업부별 레이아웃 재공품 화면 (공용)
"use client";

import { useMemo, useState } from "react";
import { useWipQuery } from "./_hooks/useWipQuery";
import type { BuKey } from "./_lib/types";
import { buildBoard } from "./_lib/layout";
import type { WipLayout } from "./_config/types";
import { CP_LAYOUT } from "./_config/cpLayout";
import { FE_LAYOUT } from "./_config/feLayout";
import { AT_LAYOUT } from "./_config/atLayout";
import LayoutBoard from "./_components/LayoutBoard";
import OtherBand from "./_components/OtherBand";

const LAYOUTS: Record<BuKey, WipLayout> = { cp: CP_LAYOUT, fe: FE_LAYOUT, at: AT_LAYOUT };
const TITLES: Record<BuKey, string> = {
  cp: "CP사업부 공정별 재공품 현황",
  fe: "FE사업부 공정별 재공품 현황",
  at: "AT사업부 공정별 재공품 현황",
};

export default function BuWipClient({ bu }: { bu: BuKey }) {
  const [showFossil, setShowFossil] = useState(false);
  const { data, loading, error, refetch } = useWipQuery(bu);

  const layout = LAYOUTS[bu];
  const unitLabel = bu === "at" ? "로트" : "대";
  const board = useMemo(
    () => buildBoard(layout, data, showFossil),
    [layout, data, showFossil],
  );

  return (
    <div className="min-h-screen bg-page px-6 py-6 text-ink">
      <div className="mx-auto flex max-w-[1900px] flex-col gap-4">
        <header className="flex items-center justify-between">
          <h1 className="text-xl font-bold">❖ {TITLES[bu]}</h1>
          {data && (
            <span className="text-xs text-ink-muted">
              재공 {data.summary.liveUnits}
              {unitLabel} · 갱신 {new Date(data.generatedAt).toLocaleTimeString("ko-KR")}
              {data.summary.unmappedUnits > 0 && ` · 위치미상 ${data.summary.unmappedUnits}`}
            </span>
          )}
        </header>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-ink-muted">
            <input
              type="checkbox"
              checked={showFossil}
              onChange={(e) => setShowFossil(e.target.checked)}
              className="h-4 w-4"
            />
            60일+ 무활동 {board.fossilCount}건 표시
          </label>
          {/* 버튼 색은 테마 토큰 사용 (globals.css --color-brand / --color-brand-strong) — 형제 화면 관용구 */}
          <button
            onClick={() => void refetch()}
            disabled={loading}
            className="ml-auto h-9 rounded-md bg-brand px-6 text-sm font-bold text-white hover:bg-brand-strong disabled:opacity-50"
          >
            {loading ? "조회 중…" : "조회"}
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <LayoutBoard layout={layout} slots={board.slots} unitLabel={unitLabel} />
        <OtherBand groups={board.others} unitLabel={unitLabel} />

        {data && !loading && board.shownUnits === 0 && (
          <div className="rounded-lg border border-line bg-surface px-4 py-6 text-center text-sm text-ink-muted">
            표시할 재공품이 없습니다
            {!showFossil && board.fossilCount > 0
              ? ` (60일+ 무활동 ${board.fossilCount}건은 토글로 표시)`
              : ""}
            .
          </div>
        )}
      </div>
    </div>
  );
}
