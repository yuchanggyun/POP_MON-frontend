// app/(protected)/pop/meta/template-apply/_components/TargetsTable.tsx
// ① 대상 계획 테이블 — 구버전 템플릿 사용 + 미시작 스텝 ≥1인 계획 목록(brief §UI요구사항①).
// UI: "Steelworks Console" pmx-grid 정렬 + 행 선택(pmx-selected 인셋 바).
import "../../../_meta-crud/meta-theme.css";
import { formatYmd, versionTransition, type ApplyTargetEntry } from "../behaviors";

export function targetKey(t: Pick<ApplyTargetEntry, "popProcSeq" | "prodPlanSeq">): string {
  return `${t.popProcSeq}-${t.prodPlanSeq}`;
}

export function TargetsTable({
  targets,
  selectedKey,
  onSelect,
  loading,
}: {
  targets: ApplyTargetEntry[];
  selectedKey: string | null;
  onSelect: (t: ApplyTargetEntry) => void;
  loading: boolean;
}) {
  return (
    <div className="max-h-[420px] min-h-[120px] overflow-auto rounded-[4px] border border-[var(--pmx-line)]">
      <table className="pmx-grid w-full border-collapse">
        <thead>
          <tr>
            <th>공정순번</th>
            <th>계획번호</th>
            <th>템플릿</th>
            <th>버전(구→신)</th>
            <th>미시작/전체</th>
            <th>기간</th>
          </tr>
        </thead>
        <tbody>
          {targets.map((t) => {
            const key = targetKey(t);
            const selected = key === selectedKey;
            return (
              <tr key={key} onClick={() => onSelect(t)} className={selected ? "pmx-selected" : ""}>
                <td className="whitespace-nowrap">{t.popProcSeq}</td>
                <td className="whitespace-nowrap">{t.prodPlanSeq}</td>
                <td className="whitespace-nowrap">{t.templateName}</td>
                <td className="whitespace-nowrap">{versionTransition(t)}</td>
                <td className="whitespace-nowrap">
                  {t.unstartedSteps} / {t.steps}
                </td>
                <td className="whitespace-nowrap">
                  {formatYmd(t.minSrtDate)} ~ {formatYmd(t.maxEndDate)}
                </td>
              </tr>
            );
          })}
          {targets.length === 0 ? (
            <tr className="!cursor-default hover:!bg-transparent">
              <td colSpan={6} className="px-2 py-6 text-center text-[12px] text-[var(--pmx-faint)]">
                {loading ? "조회 중…" : "재적용 대상 계획이 없습니다"}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
