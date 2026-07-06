// app/(protected)/track/_components/LotListPanel.tsx
"use client";

import { useMemo, useState } from "react";
import type { LotSummary } from "./types";
import LotListItem from "./LotListItem";

export default function LotListPanel({
  items,
  selectedLotId,
  onSelect,
}: {
  items: LotSummary[];
  selectedLotId: string | null;
  onSelect: (lotId: string) => void;
}) {
  const [q, setQ] = useState("");
  const [onlyInProgress, setOnlyInProgress] = useState(true);

  const filtered = useMemo(() => {
    // 진행률 0% 초과 100% 미만인 것만 필터링 (진행 중)
    const base = onlyInProgress ? items.filter((i) => i.progressPct > 0 && i.progressPct < 100) : items;
    if (!q.trim()) return base;
    const qq = q.toLowerCase();
    return base.filter(
      (i) =>
        i.machineCode.toLowerCase().includes(qq) ||
        i.lotCode.toLowerCase().includes(qq) ||
        String(i.sequence).includes(qq)
    );
  }, [items, onlyInProgress, q]);

  return (
    <div className="h-full flex flex-col">
      <div className="p-3 border-b border-slate-200 bg-white">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="호기/LOT 검색"
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-200"
        />
        <label className="mt-2 flex items-center gap-2 text-xs text-slate-600 select-none">
          <input
            type="checkbox"
            checked={onlyInProgress}
            onChange={(e) => setOnlyInProgress(e.target.checked)}
            className="accent-emerald-600"
          />
          진행중만 보기
        </label>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {filtered.map((it) => (
          <LotListItem
            key={it.lotId}
            item={it}
            selected={it.lotId === selectedLotId}
            onClick={() => onSelect(it.lotId)}
          />
        ))}
        {filtered.length === 0 && (
          <div className="p-4 text-sm text-slate-500">검색 결과가 없습니다.</div>
        )}
      </div>
    </div>
  );
}
