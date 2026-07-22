// app/(protected)/pop/meta/template-apply/_components/TargetsTable.tsx
// ① 대상 계획 테이블 — 구버전 템플릿 사용 + 미시작 스텝 ≥1인 계획 목록(brief §UI요구사항①).
// template-studio/_components/ReadOnlyGrid.tsx 표 스타일 준용 + 행 선택(라디오 대체 hover/강조).

import { formatYmd, versionTransition, type ApplyTargetEntry } from "../behaviors";

const TH_CLS =
  "sticky top-0 whitespace-nowrap border-b border-gray-200 bg-gray-50 px-2 py-1.5 text-left text-[11px] font-bold text-gray-500";
const TD_CLS = "whitespace-nowrap px-2 py-1 text-[12px] text-gray-700";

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
    <div className="max-h-[420px] min-h-[120px] overflow-auto border border-gray-200">
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={TH_CLS}>공정순번</th>
            <th className={TH_CLS}>계획번호</th>
            <th className={TH_CLS}>템플릿</th>
            <th className={TH_CLS}>버전(구→신)</th>
            <th className={TH_CLS}>미시작/전체</th>
            <th className={TH_CLS}>기간</th>
          </tr>
        </thead>
        <tbody>
          {targets.map((t) => {
            const key = targetKey(t);
            const selected = key === selectedKey;
            return (
              <tr
                key={key}
                onClick={() => onSelect(t)}
                className={`cursor-pointer border-b border-gray-100 ${
                  selected ? "bg-blue-50" : "hover:bg-gray-50"
                }`}
              >
                <td className={TD_CLS}>{t.popProcSeq}</td>
                <td className={TD_CLS}>{t.prodPlanSeq}</td>
                <td className={TD_CLS}>{t.templateName}</td>
                <td className={TD_CLS}>{versionTransition(t)}</td>
                <td className={TD_CLS}>
                  {t.unstartedSteps} / {t.steps}
                </td>
                <td className={TD_CLS}>
                  {formatYmd(t.minSrtDate)} ~ {formatYmd(t.maxEndDate)}
                </td>
              </tr>
            );
          })}
          {targets.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-2 py-6 text-center text-[12px] text-gray-400">
                {loading ? "조회 중…" : "재적용 대상 계획이 없습니다"}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
