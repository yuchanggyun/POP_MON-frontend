// app/(protected)/pop/meta/template-apply/_components/ConfirmApplyDialog.tsx
// [재적용 실행] 확인 다이얼로그 — kept/replaced/added/dropped 4수치 + baseDate 명시(brief §UI요구사항③).
// template-studio/_components/ReviseDialog.tsx 프레임 관용구를 로컬로 단순화.

import { formatYmd, summaryCounts, versionTransition, type ApplyPreview, type ApplyTargetEntry } from "../behaviors";

export function ConfirmApplyDialog({
  open,
  target,
  preview,
  busy,
  onConfirm,
  onClose,
}: {
  open: boolean;
  target: ApplyTargetEntry | null;
  preview: ApplyPreview | null;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  if (!open || !target || !preview) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-[420px] border border-gray-300 bg-white shadow-2xl">
        <div className="flex items-center border-b border-gray-200 bg-gray-100 px-3 py-2">
          <h3 className="text-[14px] font-bold text-gray-800">재적용 실행 확인</h3>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="닫기"
            className="ml-auto h-6 w-7 border border-gray-300 bg-white text-[12px] font-bold hover:bg-gray-50 disabled:opacity-40"
          >
            ✕
          </button>
        </div>
        <div className="flex flex-col gap-3 p-4">
          <p className="text-[13px] text-gray-700">
            계획번호 <span className="font-bold">{target.prodPlanSeq}</span>(공정순번{" "}
            {target.popProcSeq}) — 템플릿 {versionTransition(target)}
          </p>
          <p className="text-[12px] text-gray-500">기준일(baseDate): {formatYmd(preview.baseDate)}</p>
          <div className="grid grid-cols-2 gap-2">
            {summaryCounts(preview).map((c) => (
              <div
                key={c.label}
                className="flex items-center justify-between border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-[12px]"
              >
                <span className="text-gray-500">{c.label}</span>
                <span className="font-bold text-gray-800">{c.value}</span>
              </div>
            ))}
          </div>
          <p className="text-[11.5px] text-amber-700">
            미시작 스텝만 교체/삭제됩니다. 이미 시작된 스텝은 변경되지 않습니다.
          </p>
        </div>
        <div className="flex justify-end gap-2 border-t border-gray-200 px-3 py-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="h-8 rounded border border-gray-300 bg-white px-3 text-[13px] hover:bg-gray-50 disabled:opacity-40"
          >
            취소
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="h-8 rounded border border-gray-300 bg-blue-600 px-3 text-[13px] font-bold text-white disabled:opacity-40"
          >
            {busy ? "실행 중…" : "재적용 실행"}
          </button>
        </div>
      </div>
    </div>
  );
}
