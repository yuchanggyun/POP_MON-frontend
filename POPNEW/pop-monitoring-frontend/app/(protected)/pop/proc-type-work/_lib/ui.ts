// app/(protected)/pop/proc-type-work/_lib/ui.ts
// A안(소프트 카드) 스타일 토큰 — unit-progress/_lib/ui.ts와 동일 계열.

export const CARD_CLS =
  "rounded-xl border border-[#e9edf3] bg-white shadow-[0_2px_10px_rgba(20,40,80,0.05)]";
export const CARD_HD_CLS =
  "flex items-center gap-2 border-b border-[#f0f3f7] px-3.5 py-2.5";
export const CARD_TITLE_CLS = "text-[12.5px] font-extrabold text-[#26324a]";
export const BTN_PRI =
  "rounded-lg bg-gradient-to-b from-[#3b82f6] to-[#2a63d6] px-4 py-1.5 text-[12px] font-extrabold text-white shadow-[0_2px_6px_rgba(42,99,214,0.3)] disabled:opacity-50";

/** 조회조건 셀렉트/인풋 */
export const SEL_CLS =
  "rounded-lg border border-[#dbe2ec] bg-white px-2.5 py-1.5 text-[12px] font-bold text-[#44546b] outline-none focus:border-[#2a63d6] disabled:bg-[#f4f6fa] disabled:text-[#98a3b3]";
/** 조회조건 라벨 */
export const FLD_LABEL_CLS = "text-[11.5px] font-bold text-[#8a93a3]";

/** 세그먼트 토글 (뷰 모드 / 정렬) */
export const SEG_WRAP_CLS =
  "flex overflow-hidden rounded-lg border border-[#dbe2ec] text-[11.5px] font-extrabold";
export const segCls = (active: boolean): string =>
  active
    ? "bg-[#2a63d6] px-2.5 py-1 text-white"
    : "bg-white px-2.5 py-1 text-[#8a93a3] hover:bg-[#f4f6fa]";
