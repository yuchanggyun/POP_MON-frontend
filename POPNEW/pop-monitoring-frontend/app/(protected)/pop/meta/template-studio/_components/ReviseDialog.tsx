// app/(protected)/pop/meta/template-studio/_components/ReviseDialog.tsx
// [개정] 다이얼로그 — 사유(선택) + 구버전 처리 라디오(필수, 기본 선택 없음 — brief §UI요구사항).
// work-entry/_components/dialogs.tsx DialogFrame 관용구를 로컬로 단순화(work-entry 전용 _lib 의존 제거).
// UI: "Steelworks Console" 정렬 — 2px 페트롤 상단선 카드 + pmx-section 제목 + pmx 버튼.
import "../../../_meta-crud/meta-theme.css";
import type { PredecessorAction } from "../behaviors";

export function ReviseDialog({
  open,
  note,
  action,
  busy,
  onChangeNote,
  onChangeAction,
  onSubmit,
  onClose,
}: {
  open: boolean;
  note: string;
  action: PredecessorAction | null;
  busy: boolean;
  onChangeNote: (v: string) => void;
  onChangeAction: (v: PredecessorAction) => void;
  onSubmit: () => void;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-[480px] rounded-[4px] border border-[var(--pmx-line)] border-t-2 border-t-[var(--pmx-primary)] bg-[var(--pmx-surface)] shadow-2xl">
        <div className="flex min-h-[38px] items-center border-b border-[var(--pmx-line)] px-3">
          <h3 className="pmx-section">템플릿 개정</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="pmx-btn ml-auto h-6 w-7 justify-center px-0 text-[12px]"
          >
            ✕
          </button>
        </div>
        <div className="flex flex-col gap-3 p-4">
          <label className="flex flex-col gap-1">
            <span className="pmx-label">개정 사유</span>
            <textarea
              className="pmx-control h-20 resize-none py-1.5"
              value={note}
              onChange={(e) => onChangeNote(e.target.value)}
              placeholder="선택 입력"
            />
          </label>
          <div className="flex flex-col gap-1.5">
            <span className="pmx-label">
              구버전 처리 <span className="text-[var(--pmx-danger)]">*필수</span>
            </span>
            <label className="flex items-center gap-1.5 text-[13px] text-[var(--pmx-ink)]">
              <input
                type="radio"
                name="predecessorAction"
                checked={action === "keep"}
                onChange={() => onChangeAction("keep")}
              />
              활성 유지
            </label>
            <label className="flex items-center gap-1.5 text-[13px] text-[var(--pmx-ink)]">
              <input
                type="radio"
                name="predecessorAction"
                checked={action === "retire"}
                onChange={() => onChangeAction("retire")}
              />
              폐기
            </label>
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-[var(--pmx-line)] px-3 py-2.5">
          <button type="button" onClick={onClose} className="pmx-btn">
            취소
          </button>
          <button
            type="button"
            disabled={action === null || busy}
            onClick={onSubmit}
            className="pmx-btn pmx-btn-primary"
          >
            {busy ? "실행 중…" : "실행"}
          </button>
        </div>
      </div>
    </div>
  );
}
