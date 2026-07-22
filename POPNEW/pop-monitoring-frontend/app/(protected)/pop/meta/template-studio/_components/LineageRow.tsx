// app/(protected)/pop/meta/template-studio/_components/LineageRow.tsx
// 계보 목록 한 행 — 버전 배지 + 템플릿명 + 상태 배지(D/A/R) + 사용 배지(planCount/startedPlanCount).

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
      className={`flex w-full items-center justify-between gap-2 border-t border-gray-100 px-2 py-1.5 text-left text-[12.5px] first:border-t-0 hover:bg-gray-50 ${
        selected ? "bg-blue-50" : ""
      } ${indent ? "pl-5" : ""}`}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="shrink-0 font-mono text-[11px] text-gray-400">v{entry.version}</span>
        <span className="truncate text-gray-800">{entry.templateName}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        <span className={`rounded-full border px-1.5 py-0.5 text-[10.5px] font-bold ${badge.cls}`}>
          {badge.label}
        </span>
        <span className="text-[10.5px] text-gray-400">{formatUsage(entry)}</span>
      </span>
    </button>
  );
}
