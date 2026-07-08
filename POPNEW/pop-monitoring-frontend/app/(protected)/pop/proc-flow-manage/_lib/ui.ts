// app/(protected)/pop/proc-flow-manage/_lib/ui.ts
// A안(소프트 카드 대시보드) 스타일 토큰 + 진행현황/완료율 파생 순수함수.
// 스펙: docs/superpowers/specs/2026-07-08-pop-proc-flow-manage-redesign-design.md §2·§3.1

/* ---------- 스타일 토큰 (Tailwind arbitrary hex) ---------- */
export const CARD_CLS =
  "rounded-xl border border-[#e9edf3] bg-white shadow-[0_2px_10px_rgba(20,40,80,0.05)]";
export const CARD_HD_CLS =
  "flex items-center gap-2 border-b border-[#f0f3f7] px-3.5 py-2.5";
export const CARD_TITLE_CLS = "text-[12.5px] font-extrabold text-[#26324a]";
export const CARD_SUB_CLS = "ml-auto truncate text-[11px] text-[#98a3b3]";
export const CARD_CNT_CLS =
  "rounded-full bg-[#eef4ff] px-2 py-0.5 text-[11px] font-bold text-[#2456c7]";
export const BTN_PRI =
  "rounded-lg bg-gradient-to-b from-[#3b82f6] to-[#2a63d6] px-4 py-1.5 text-[12px] font-extrabold text-white shadow-[0_2px_6px_rgba(42,99,214,0.3)] disabled:opacity-50";
export const BTN_SEC =
  "rounded-lg border border-[#dbe2ec] bg-white px-4 py-1.5 text-[12px] font-bold text-[#44546b] hover:bg-[#f7f9fc] disabled:opacity-50";

/* ---------- 색상 (인라인 style용) ---------- */
export const C_DONE_BG = "#eafaf0";
export const C_DONE_FG = "#1f8a3b";
export const C_DONE_PROC = "#5a7a66";
export const C_TODO_FG = "#b7c0cd";
export const C_TOT = "#e0592e";

/* ---------- 파생 순수함수 ---------- */

/** SS1 CompleteRate 'NN.NN%' → 정수 % + tone(<60 mid). 빈값/실패 → {0, mid} */
export function parseRate(
  completeRate: string | null | undefined,
): { pct: number; tone: "high" | "mid" } {
  const m = (completeRate ?? "").trim().match(/(\d+(?:\.\d+)?)\s*%/);
  const pct = m ? Math.round(Number(m[1])) : 0;
  return { pct, tone: pct < 60 ? "mid" : "high" };
}

/** 진행률 바 색상 — <60% amber, else green (PlanGrid·ProgressCrossTab 공용) */
export function barColor(pct: number): string {
  return pct < 60 ? "#e59422" : "#2ea24a";
}

/** 크로스탭 한 행의 셀 StatusValue 배열 → 완료/전체 진행률 (빈 셀 제외) */
export function rowProgress(
  statusValues: (string | null | undefined)[],
): { done: number; total: number; pct: number } {
  let done = 0;
  let total = 0;
  for (const raw of statusValues) {
    const v = (raw ?? "").trim();
    if (v === "") continue;
    total++;
    if (v.startsWith("완료")) done++;
  }
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

/** 'YYYYMMDD' → 'MM-DD' (셀 표기). 8자리 아니면 원문(트림) */
export function shortDate(ymd: string | null | undefined): string {
  const s = (ymd ?? "").trim();
  return /^\d{8}$/.test(s) ? `${s.slice(4, 6)}-${s.slice(6, 8)}` : s;
}

/**
 * 크로스탭 셀 StatusValue('완료 / YYYYMMDD\n\nBP_공정명' | '미완 /\n\nBP_공정명' | '')
 * → {done, date(MM-DD), proc(원문 유지)}. 빈 셀 → 모두 빈값.
 */
export function parseCell(
  statusValue: string | null | undefined,
): { done: boolean; date: string; proc: string } {
  const v = (statusValue ?? "").replace(/\r\n/g, "\n");
  if (v.trim() === "") return { done: false, date: "", proc: "" };
  const firstLine = (v.split("\n")[0] ?? "").trim();
  const done = firstLine.startsWith("완료");
  const dm = firstLine.match(/(\d{8})/);
  const date = dm ? shortDate(dm[1]) : "";
  const lines = v.split("\n").map((x) => x.trim()).filter(Boolean);
  const proc = lines.length ? lines[lines.length - 1] : "";
  return { done, date, proc };
}
