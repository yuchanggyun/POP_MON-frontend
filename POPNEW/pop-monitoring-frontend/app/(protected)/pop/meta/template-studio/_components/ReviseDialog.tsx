// app/(protected)/pop/meta/template-studio/_components/ReviseDialog.tsx
// [개정] 다이얼로그 — 사유(선택) + 구버전 처리 라디오(필수, 기본 선택 없음 — brief §UI요구사항).
// work-entry/_components/dialogs.tsx DialogFrame 관용구를 로컬로 단순화(work-entry 전용 _lib 의존 제거).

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
      <div className="w-[480px] border border-gray-300 bg-white shadow-2xl">
        <div className="flex items-center border-b border-gray-200 bg-gray-100 px-3 py-2">
          <h3 className="text-[14px] font-bold text-gray-800">템플릿 개정</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="ml-auto h-6 w-7 border border-gray-300 bg-white text-[12px] font-bold hover:bg-gray-50"
          >
            ✕
          </button>
        </div>
        <div className="flex flex-col gap-3 p-4">
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-bold text-gray-600">개정 사유</span>
            <textarea
              className="h-20 resize-none border border-gray-300 px-2 py-1.5 text-[13px] outline-none"
              value={note}
              onChange={(e) => onChangeNote(e.target.value)}
              placeholder="선택 입력"
            />
          </label>
          <div className="flex flex-col gap-1.5">
            <span className="text-[12px] font-bold text-gray-600">
              구버전 처리 <span className="text-red-500">*필수</span>
            </span>
            <label className="flex items-center gap-1.5 text-[13px]">
              <input
                type="radio"
                name="predecessorAction"
                checked={action === "keep"}
                onChange={() => onChangeAction("keep")}
              />
              활성 유지
            </label>
            <label className="flex items-center gap-1.5 text-[13px]">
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
        <div className="flex justify-end gap-2 border-t border-gray-200 px-3 py-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-8 rounded border border-gray-300 bg-white px-3 text-[13px] hover:bg-gray-50"
          >
            취소
          </button>
          <button
            type="button"
            disabled={action === null || busy}
            onClick={onSubmit}
            className="h-8 rounded border border-gray-300 bg-blue-600 px-3 text-[13px] font-bold text-white disabled:opacity-40"
          >
            {busy ? "실행 중…" : "실행"}
          </button>
        </div>
      </div>
    </div>
  );
}
