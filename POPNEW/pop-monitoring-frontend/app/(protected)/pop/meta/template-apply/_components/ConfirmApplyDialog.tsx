// app/(protected)/pop/meta/template-apply/_components/ConfirmApplyDialog.tsx
// [재적용 실행] 확인 다이얼로그 — kept/replaced/added/dropped 4수치 + baseDate 명시(brief §UI요구사항③).
// template-studio/_components/ReviseDialog.tsx 프레임 관용구를 로컬로 단순화.
// UI: "Steelworks Console" 정렬 — 2px 페트롤 상단선 카드 + pmx-section 제목 + pmx 버튼.
import "../../../_meta-crud/meta-theme.css";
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
      <div className="w-[420px] rounded-[4px] border border-[var(--pmx-line)] border-t-2 border-t-[var(--pmx-primary)] bg-[var(--pmx-surface)] shadow-2xl">
        <div className="flex min-h-[38px] items-center border-b border-[var(--pmx-line)] px-3">
          <h3 className="pmx-section">재적용 실행 확인</h3>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="닫기"
            className="pmx-btn ml-auto h-6 w-7 justify-center px-0 text-[12px]"
          >
            ✕
          </button>
        </div>
        <div className="flex flex-col gap-3 p-4">
          <p className="text-[13px] text-[var(--pmx-ink)]">
            계획번호 <span className="font-bold">{target.prodPlanSeq}</span>(공정순번{" "}
            {target.popProcSeq}) — 템플릿 {versionTransition(target)}
          </p>
          <p className="text-[12px] text-[var(--pmx-muted)]">
            기준일(baseDate): {formatYmd(preview.baseDate)}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {summaryCounts(preview).map((c) => (
              <div
                key={c.label}
                className="flex items-center justify-between rounded-[3px] border border-[var(--pmx-line)] bg-[#f6f9fb] px-2.5 py-1.5 text-[12px]"
              >
                <span className="text-[var(--pmx-muted)]">{c.label}</span>
                <span className="font-bold tabular-nums text-[var(--pmx-ink)]">{c.value}</span>
              </div>
            ))}
          </div>
          <p className="text-[11.5px] text-[var(--pmx-amber)]">
            미시작 스텝만 교체/삭제됩니다. 이미 시작된 스텝은 변경되지 않습니다.
          </p>
        </div>
        <div className="flex justify-end gap-2 border-t border-[var(--pmx-line)] px-3 py-2.5">
          <button type="button" disabled={busy} onClick={onClose} className="pmx-btn">
            취소
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="pmx-btn pmx-btn-primary"
          >
            {busy ? "실행 중…" : "재적용 실행"}
          </button>
        </div>
      </div>
    </div>
  );
}
