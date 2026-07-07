// app/(protected)/pop/work-entry/_components/MessageDialog.tsx
// 원화면 MessageBox(MsgBoxTypeOK/YesNo) + 읽기 전용 게이트 다이얼로그

"use client";

import { useT } from "../_lib/terms";

export interface DialogState {
  title?: string;
  message: string;
  /** true면 확인/취소 (MsgBoxTypeYesNo), 기본 확인만 */
  confirm?: boolean;
  onYes?: () => void;
}

export function MessageDialog({
  state,
  onClose,
}: {
  state: DialogState | null;
  onClose: () => void;
}) {
  const t = useT();
  if (!state) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35">
      <div className="min-w-[340px] max-w-[480px] border border-[#8d949e] bg-[#f5f5f7] shadow-xl">
        <div className="border-b border-[#c9ced5] bg-[#dde6f2] px-3 py-1.5 text-[13px] font-bold text-[#1b2430]">
          {t(state.title || "POP 공정실적등록(N)")}
        </div>
        <div className="whitespace-pre-line px-5 py-5 text-[14px] leading-relaxed text-[#1b2430]">
          {t(state.message)}
        </div>
        <div className="flex justify-center gap-2 border-t border-[#d7dbe0] px-3 py-2.5">
          <button
            type="button"
            onClick={() => {
              state.onYes?.();
              onClose();
            }}
            className="min-w-[84px] border border-[#8d949e] bg-gradient-to-b from-white to-[#dfe3e8] px-4 py-1.5 text-[13px] font-bold hover:from-[#f2f6fb] hover:to-[#cfd6de] active:translate-y-px"
          >
            확인
          </button>
          {state.confirm ? (
            <button
              type="button"
              onClick={onClose}
              className="min-w-[84px] border border-[#8d949e] bg-gradient-to-b from-white to-[#dfe3e8] px-4 py-1.5 text-[13px] font-bold hover:from-[#f2f6fb] hover:to-[#cfd6de] active:translate-y-px"
            >
              취소
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
