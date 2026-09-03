// app/(protected)/pop/meta/template-studio/_components/CloneDialog.tsx
// [복제] 다이얼로그 — 새 템플릿명(필수, ≤100자) + 사유(선택, ≤400자).
// 이름 중복은 UX 선차단(isDuplicateName) — 최종 판정은 화면5 Check SP(evdm_SPDPOPProcTemplateCheck 메시지 6).
// UI: ReviseDialog 동형 — "Steelworks Console" 2px 페트롤 상단선 카드 + pmx 컨트롤.
import "../../../_meta-crud/meta-theme.css";
import { REVISION_NOTE_MAX, TEMPLATE_NAME_MAX } from "../behaviors";

export function CloneDialog({
  open,
  sourceName,
  name,
  note,
  duplicate,
  busy,
  onChangeName,
  onChangeNote,
  onSubmit,
  onClose,
}: {
  open: boolean;
  sourceName: string;
  name: string;
  note: string;
  duplicate: boolean;
  busy: boolean;
  onChangeName: (v: string) => void;
  onChangeNote: (v: string) => void;
  onSubmit: () => void;
  onClose: () => void;
}) {
  if (!open) return null;
  const empty = name.trim() === "";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-[480px] rounded-[4px] border border-[var(--pmx-line)] border-t-2 border-t-[var(--pmx-primary)] bg-[var(--pmx-surface)] shadow-2xl">
        <div className="flex min-h-[38px] items-center border-b border-[var(--pmx-line)] px-3">
          <h3 className="pmx-section">템플릿 복제</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="pmx-btn ml-auto h-6 w-7 justify-center px-0 text-[12px]"
          >
            ✕
          </button>
        </div>
        <form
          className="flex flex-col gap-3 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!empty && !duplicate && !busy) onSubmit();
          }}
        >
          <p className="text-[12px] leading-relaxed text-[var(--pmx-muted)]">
            원본 <span className="font-semibold text-[var(--pmx-ink)]">{sourceName}</span> 의
            공정순서·공정계획을 새 계보(v1 초안)로 복사합니다. 원본은 바뀌지 않습니다.
          </p>
          <label className="flex flex-col gap-1">
            <span className="pmx-label">
              새 템플릿명 <span className="text-[var(--pmx-danger)]">*필수</span>
            </span>
            <input
              type="text"
              className="pmx-control"
              value={name}
              maxLength={TEMPLATE_NAME_MAX}
              onChange={(e) => onChangeName(e.target.value)}
              autoFocus
            />
            {duplicate ? (
              <span className="text-[11.5px] font-semibold text-[var(--pmx-amber)]">
                이미 같은 이름의 템플릿이 있습니다
              </span>
            ) : (
              <span className="text-[11px] tabular-nums text-[var(--pmx-faint)]">
                {name.length} / {TEMPLATE_NAME_MAX}
              </span>
            )}
          </label>
          <label className="flex flex-col gap-1">
            <span className="pmx-label">복제 사유</span>
            <textarea
              className="pmx-control h-20 resize-none py-1.5"
              value={note}
              maxLength={REVISION_NOTE_MAX}
              onChange={(e) => onChangeNote(e.target.value)}
              placeholder="선택 입력"
            />
          </label>
        </form>
        <div className="flex justify-end gap-2 border-t border-[var(--pmx-line)] px-3 py-2.5">
          <button type="button" onClick={onClose} className="pmx-btn">
            취소
          </button>
          <button
            type="button"
            disabled={empty || duplicate || busy}
            onClick={onSubmit}
            className="pmx-btn pmx-btn-primary"
          >
            {busy ? "복제 중…" : "복제"}
          </button>
        </div>
      </div>
    </div>
  );
}
