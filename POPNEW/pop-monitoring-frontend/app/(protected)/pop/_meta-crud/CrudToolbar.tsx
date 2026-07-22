"use client";
// 그리드 툴바 — "Steelworks Console": 조회·행조작은 쿼이엇 버튼, 저장은 페트롤 프라이머리
// + 변경건수 칩, 게이트 잠금은 앰버 도트로 식별. (2026-07-22 UI 전면 재정비)
import "./meta-theme.css";

interface Props {
  onQuery: () => void;
  onAddRow: () => void;
  onDeleteRow: () => void;
  onSave: () => void;
  dirtyCount: number;
  writeEnabled: boolean;
}

export default function CrudToolbar({
  onQuery,
  onAddRow,
  onDeleteRow,
  onSave,
  dirtyCount,
  writeEnabled,
}: Props) {
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" className="pmx-btn" onClick={onQuery}>
        조회
      </button>
      <button type="button" className="pmx-btn" onClick={onAddRow} disabled={!writeEnabled}>
        행추가
      </button>
      <button type="button" className="pmx-btn" onClick={onDeleteRow} disabled={!writeEnabled}>
        행삭제
      </button>
      <button
        type="button"
        className="pmx-btn pmx-btn-primary min-w-[72px] justify-center"
        onClick={onSave}
        disabled={!writeEnabled || dirtyCount === 0}
      >
        저장
        {dirtyCount > 0 ? (
          <span className="rounded-full bg-white/25 px-1.5 text-[11px] font-bold tabular-nums">
            {dirtyCount}
          </span>
        ) : null}
      </button>
      {!writeEnabled && (
        <span className="ml-1 inline-flex items-center gap-1.5 text-[11.5px] text-[var(--pmx-amber)]">
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-[var(--pmx-amber)]" />
          쓰기 잠금 (조회 전용)
        </span>
      )}
    </div>
  );
}
