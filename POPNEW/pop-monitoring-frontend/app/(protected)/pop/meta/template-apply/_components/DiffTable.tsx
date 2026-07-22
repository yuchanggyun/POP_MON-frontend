// app/(protected)/pop/meta/template-apply/_components/DiffTable.tsx
// ② 미리보기 diff 테이블 — kind별 색(keep 회색·replace 파랑·add 초록·drop 취소선, brief §UI요구사항②).
// preview/execute 응답(ApplyPreview.steps) 공용 렌더 — execute 후 ApplyResult도 동일 shape이라 재사용 가능.

import { kindBadge, kindTextCls, stepDateLabel, type ApplyStepDiff } from "../behaviors";

const TH_CLS =
  "sticky top-0 whitespace-nowrap border-b border-gray-200 bg-gray-50 px-2 py-1.5 text-left text-[11px] font-bold text-gray-500";
const TD_CLS = "whitespace-nowrap px-2 py-1 text-[12px]";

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
    <div className="max-h-[420px] min-h-[120px] overflow-auto border border-gray-200">
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={TH_CLS}>구분</th>
            <th className={TH_CLS}>템플릿공정순서</th>
            <th className={TH_CLS}>공정명</th>
            <th className={TH_CLS}>일자(구→신)</th>
          </tr>
        </thead>
        <tbody>
          {steps.map((s, idx) => {
            const badge = kindBadge(s.kind);
            return (
              <tr
                key={`${s.popProcSerl ?? "add"}-${s.templatProcNo}-${s.procTypeSeq}-${s.procSeq}-${idx}`}
                className="border-b border-gray-100"
              >
                <td className={TD_CLS}>
                  <span className={`rounded-full border px-1.5 py-0.5 text-[10.5px] font-bold ${badge.cls}`}>
                    {badge.label}
                  </span>
                </td>
                <td className={`${TD_CLS} ${kindTextCls(s.kind)}`}>{s.templatProcNo}</td>
                <td className={`${TD_CLS} ${kindTextCls(s.kind)}`}>{s.procName ?? "-"}</td>
                <td className={`${TD_CLS} ${kindTextCls(s.kind)}`}>{stepDateLabel(s)}</td>
              </tr>
            );
          })}
          {steps.length === 0 ? (
            <tr>
              <td colSpan={4} className="px-2 py-6 text-center text-[12px] text-gray-400">
                {loading ? "조회 중…" : emptyLabel}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
