// app/(protected)/pop/unit-progress/_lib/ui.ts
// A안(소프트 카드) 스타일 토큰 + 표시용 순수함수.
// 스펙: docs/superpowers/specs/2026-07-13-pop-unit-progress-web-design.md §5

/* ---------- 스타일 토큰 (proc-flow-manage ui.ts와 동일 계열) ---------- */
export const CARD_CLS =
  "rounded-xl border border-[#e9edf3] bg-white shadow-[0_2px_10px_rgba(20,40,80,0.05)]";
export const CARD_HD_CLS =
  "flex items-center gap-2 border-b border-[#f0f3f7] px-3.5 py-2.5";
export const CARD_TITLE_CLS = "text-[12.5px] font-extrabold text-[#26324a]";
export const BTN_PRI =
  "rounded-lg bg-gradient-to-b from-[#3b82f6] to-[#2a63d6] px-4 py-1.5 text-[12px] font-extrabold text-white shadow-[0_2px_6px_rgba(42,99,214,0.3)] disabled:opacity-50";

export type ProcStatus = "error" | "done" | "working" | "idle";

/** 상태 뱃지 메타 (설계서 뱃지 색: 완료 진회색/작업중 주황/이상 빨강/미진행 연회색) */
export const STATUS_META: Record<
  ProcStatus,
  { label: string; bg: string; fg: string }
> = {
  done: { label: "작업완료", bg: "#3f4a5c", fg: "#ffffff" },
  working: { label: "작업중", bg: "#f5a35c", fg: "#5c3a12" },
  error: { label: "공정이상", bg: "#e03e3e", fg: "#ffffff" },
  idle: { label: "미진행", bg: "#e7ebf1", fg: "#8a93a3" },
};

export const RISK_META: Record<string, { bg: string; fg: string }> = {
  높음: { bg: "#eafaf0", fg: "#1f8a3b" },
  보통: { bg: "#fdf3e2", fg: "#a86a12" },
  위험: { bg: "#fdeaea", fg: "#c22525" },
  판정불가: { bg: "#eef1f5", fg: "#8a93a3" },
};

/* ---------- 표시용 순수함수 ---------- */

/** 분 → 'N시간 N분' (1시간 미만 'N분', null → '–') */
export function fmtMin(min: number | null | undefined): string {
  if (min == null) return "–";
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? `${h}시간 ${m}분` : `${m}분`;
}

/** 'YYYYMMDD HH:MM' | 'YYYYMMDD' → 'YYYY-MM-DD[ HH:MM]' (비정형 → '–') */
export function fmtAt(at: string | null | undefined): string {
  const s = (at ?? "").trim();
  const m = /^(\d{4})(\d{2})(\d{2})( \d{2}:\d{2})?$/.exec(s);
  if (!m) return "–";
  return `${m[1]}-${m[2]}-${m[3]}${m[4] ?? ""}`;
}

/** input[type=month] 'YYYY-MM' → 'YYYYMM' */
export const monthToYyyymm = (v: string): string => v.replaceAll("-", "");

/** 진행률 바 색 — <60% amber, else green (proc-flow-manage 관례) */
export function barColor(pct: number): string {
  return pct < 60 ? "#e59422" : "#2ea24a";
}
