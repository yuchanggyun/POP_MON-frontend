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
      <div className="min-w-[340px] max-w-[480px] rounded border border-[#78838f] border-t-2 border-t-[#008D62] bg-[#eef2f7] shadow-xl">
        <div className="border-b border-[#78838f] bg-[#eef2f5] px-3 py-1.5 text-[13px] font-bold text-[#18202b]">
          {t(state.title || "POP 공정실적등록(N)")}
        </div>
        <div className="whitespace-pre-line px-5 py-5 text-[14px] leading-relaxed text-[#18202b]">
          {t(state.message)}
        </div>
        <div className="flex justify-center gap-2 border-t border-[#78838f] px-3 py-2.5">
          <button
            type="button"
            onClick={() => {
              state.onYes?.();
              onClose();
            }}
            className="min-w-[84px] border border-[#78838f] bg-white px-4 py-1.5 text-[13px] font-bold hover:bg-[#eef2f5] active:translate-y-px"
          >
            확인
          </button>
          {state.confirm ? (
            <button
              type="button"
              onClick={onClose}
              className="min-w-[84px] border border-[#78838f] bg-white px-4 py-1.5 text-[13px] font-bold hover:bg-[#eef2f5] active:translate-y-px"
            >
              취소
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
