// app/(protected)/pop/proc-error/_lib/ui.ts
// A안(소프트 카드 대시보드) 스타일 토큰 — proc-flow-status/_lib/ui.ts fork 준거
// (공유 컴포넌트 무영향을 위한 화면 전용 사본 선례). + 공정이상 전용 경과/상태 색.

/* ---------- 스타일 토큰 (Tailwind arbitrary hex) ---------- */
export const CARD_CLS =
  "rounded-xl border border-[#e9edf3] bg-white shadow-[0_2px_10px_rgba(20,40,80,0.05)]";
export const CARD_HD_CLS =
  "flex items-center gap-2 border-b border-[#f0f3f7] px-3.5 py-2.5";
export const CARD_TITLE_CLS = "text-[12.5px] font-extrabold text-[#26324a]";
export const CARD_SUB_CLS = "ml-auto truncate text-[11px] text-[#98a3b3]";
export const CARD_CNT_CLS =
  "rounded-full bg-[#eef4ff] px-2 py-0.5 text-[11px] font-bold text-[#2456c7]";

/* ---------- 경과일수 뱃지 (미결 방치 심각도) ---------- */
export function agingBadge(days: number | null): {
  cls: string;
  label: string;
} {
  if (days == null) return { cls: "bg-[#eef2f8] text-[#5a6b82]", label: "-" };
  const label = `${days}일`;
  if (days >= 180) return { cls: "bg-[#fdecea] text-[#c0392b]", label };
  if (days >= 90) return { cls: "bg-[#fef3e2] text-[#c96a10]", label };
  if (days >= 30) return { cls: "bg-[#fdf7dd] text-[#9c7c0a]", label };
  return { cls: "bg-[#eef2f8] text-[#5a6b82]", label };
}

/* ---------- 유형(StopType) 색 — 분포바/칩 공용 ---------- */
export const STOP_TYPE_COLORS: Record<number, string> = {
  2000293001: "#e0592e", // 설계/품질결함
  2000293002: "#2a63d6", // 결품
  2000293003: "#8a94a6", // 기타
};
export const stopTypeColor = (stopType: number): string =>
  STOP_TYPE_COLORS[stopType] ?? "#8a94a6";

/* ---------- 부서 처리상태 ---------- */
export function deptStatusBadge(d: {
  procErrorYN: string;
  receivedDate: string | null;
}): { cls: string; label: string } {
  if (d.procErrorYN === "1")
    return { cls: "bg-[#eafaf0] text-[#1f8a3b]", label: "해제" };
  if ((d.receivedDate ?? "").trim() !== "")
    return { cls: "bg-[#eef4ff] text-[#2456c7]", label: "접수" };
  return { cls: "bg-[#fdecea] text-[#c0392b]", label: "미접수" };
}
