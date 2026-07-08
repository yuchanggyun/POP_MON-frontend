"use client";

interface Props {
  onQuery: () => void;
  onAddRow: () => void;
  onDeleteRow: () => void;
  onSave: () => void;
  dirtyCount: number;
  writeEnabled: boolean;
}

const BTN = "h-8 rounded border border-gray-300 bg-white px-3 text-sm hover:bg-gray-50 disabled:opacity-40";

export default function CrudToolbar({
  onQuery,
  onAddRow,
  onDeleteRow,
  onSave,
  dirtyCount,
  writeEnabled,
}: Props) {
  return (
    <div className="flex items-center gap-2">
      <button type="button" className={BTN} onClick={onQuery}>
        조회
      </button>
      <button type="button" className={BTN} onClick={onAddRow} disabled={!writeEnabled}>
        행추가
      </button>
      <button type="button" className={BTN} onClick={onDeleteRow} disabled={!writeEnabled}>
        행삭제
      </button>
      <button
        type="button"
        className="h-8 rounded bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-40"
        onClick={onSave}
        disabled={!writeEnabled || dirtyCount === 0}
      >
        저장{dirtyCount > 0 ? ` (${dirtyCount})` : ""}
      </button>
      {!writeEnabled && (
        <span className="text-xs text-gray-400">쓰기 게이트 비활성 (조회 전용)</span>
      )}
    </div>
  );
}
