// app/(protected)/monit/hed/wip/_components/FilterBar.tsx — 사업부/공정그룹/화석 토글
import type { BuKey } from "../_lib/types";

export type GroupFilter = "all" | "jegwan" | "assembly";

interface Props {
  bu: BuKey;
  group: GroupFilter;
  hasJegwan: boolean;
  showFossil: boolean;
  fossilCount: number;
  loading: boolean;
  onBu: (bu: BuKey) => void;
  onGroup: (g: GroupFilter) => void;
  onFossil: (v: boolean) => void;
  onRefresh: () => void;
}

const BU_OPTIONS: Array<{ key: BuKey; label: string }> = [
  { key: "fe", label: "FE사업부" },
  { key: "cp", label: "CP사업부" },
  { key: "at", label: "AT사업부" },
];

const selectCls =
  "rounded border border-line bg-white px-3 py-1.5 text-sm text-ink shadow-sm";

export default function FilterBar({
  bu, group, hasJegwan, showFossil, fossilCount, loading,
  onBu, onGroup, onFossil, onRefresh,
}: Props) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <label className="flex items-center gap-2 text-sm text-ink-muted">
        사업부 :
        <select value={bu} onChange={(e) => onBu(e.target.value as BuKey)} className={selectCls}>
          {BU_OPTIONS.map((o) => (
            <option key={o.key} value={o.key}>{o.label}</option>
          ))}
        </select>
      </label>
      {hasJegwan && (
        <label className="flex items-center gap-2 text-sm text-ink-muted">
          제관/조립 :
          <select
            value={group}
            onChange={(e) => onGroup(e.target.value as GroupFilter)}
            className={selectCls}
          >
            <option value="all">전체</option>
            <option value="jegwan">제관</option>
            <option value="assembly">조립</option>
          </select>
        </label>
      )}
      <label className="flex items-center gap-2 text-sm text-ink-muted">
        <input
          type="checkbox"
          checked={showFossil}
          onChange={(e) => onFossil(e.target.checked)}
          className="h-4 w-4"
        />
        60일+ 무활동 {fossilCount}건 표시
      </label>
      <button
        onClick={onRefresh}
        disabled={loading}
        className="ml-auto rounded bg-brand px-5 py-1.5 text-sm font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
      >
        {loading ? "조회 중…" : "조회"}
      </button>
    </div>
  );
}
