// app/(protected)/pop/meta/template-studio/_components/LineageRow.tsx
// 계보 목록 한 행 — 버전 배지 + 템플릿명 + 상태 배지(D/A/R) + 사용 배지(planCount/startedPlanCount).
// UI: "Steelworks Console" 정렬 — 선택 행은 그리드와 동형인 페트롤 인셋 바로 표시.
import "../../../_meta-crud/meta-theme.css";
import { formatUsage, statusBadge, type StudioTemplateVersionEntry } from "../behaviors";

export function LineageRow({
  entry,
  selected,
  onSelect,
  indent,
}: {
  entry: StudioTemplateVersionEntry;
  selected: boolean;
  onSelect: () => void;
  indent?: boolean;
}) {
  const badge = statusBadge(entry.status);
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex w-full items-center justify-between gap-2 border-t border-[var(--pmx-line)] px-2 py-1.5 text-left text-[12.5px] first:border-t-0 hover:bg-[#f6f9fb] ${
        selected ? "bg-[var(--pmx-primary-soft)] shadow-[inset_3px_0_0_var(--pmx-primary)]" : ""
      } ${indent ? "pl-5" : ""}`}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="shrink-0 font-mono text-[11px] text-[var(--pmx-faint)]">v{entry.version}</span>
        <span className="truncate text-[var(--pmx-ink)]">{entry.templateName}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        <span className={badge.cls}>{badge.label}</span>
        <span className="text-[10.5px] text-[var(--pmx-faint)]">{formatUsage(entry)}</span>
      </span>
    </button>
  );
}
