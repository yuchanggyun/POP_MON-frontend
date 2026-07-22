// app/(protected)/pop/meta/template-apply/_components/DiffTable.tsx
// ② 미리보기 diff 테이블 — kind별 색(keep neutral·replace info·add petrol·drop 취소선, brief §UI요구사항②).
// preview/execute 응답(ApplyPreview.steps) 공용 렌더 — execute 후 ApplyResult도 동일 shape이라 재사용 가능.
// UI: "Steelworks Console" pmx-grid 정렬 — 시각 전용.
import "../../../_meta-crud/meta-theme.css";
import { kindBadge, kindTextCls, stepDateLabel, type ApplyStepDiff } from "../behaviors";

export function DiffTable({
  steps,
  loading,
  emptyLabel,
}: {
  steps: ApplyStepDiff[];
  loading: boolean;
  emptyLabel: string;
}) {
  return (
    <div className="max-h-[420px] min-h-[120px] overflow-auto rounded-[4px] border border-[var(--pmx-line)]">
      <table className="pmx-grid w-full border-collapse">
        <thead>
          <tr>
            <th>구분</th>
            <th>템플릿공정순서</th>
            <th>공정명</th>
            <th>일자(구→신)</th>
          </tr>
        </thead>
        <tbody>
          {steps.map((s, idx) => {
            const badge = kindBadge(s.kind);
            return (
              <tr
                key={`${s.popProcSerl ?? "add"}-${s.templatProcNo}-${s.procTypeSeq}-${s.procSeq}-${idx}`}
                className="!cursor-default hover:!bg-transparent"
              >
                <td>
                  <span className={badge.cls}>{badge.label}</span>
                </td>
                <td className={`whitespace-nowrap ${kindTextCls(s.kind)}`}>{s.templatProcNo}</td>
                <td className={`whitespace-nowrap ${kindTextCls(s.kind)}`}>{s.procName ?? "-"}</td>
                <td className={`whitespace-nowrap ${kindTextCls(s.kind)}`}>{stepDateLabel(s)}</td>
              </tr>
            );
          })}
          {steps.length === 0 ? (
            <tr className="!cursor-default hover:!bg-transparent">
              <td colSpan={4} className="px-2 py-6 text-center text-[12px] text-[var(--pmx-faint)]">
                {loading ? "조회 중…" : emptyLabel}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
