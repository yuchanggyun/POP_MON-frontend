// app/(protected)/pop/proc-type-work/_lib/format.ts
// 공수 파싱/포맷 유틸 (식별 개선 뷰 v2 — Dense Pro Light 합성안)

/** '49:30' (H:MM) → 분. 형식 불일치 시 null */
export function parseHoursToMin(value: string): number | null {
  const m = /^(\d+):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** '85시간 0분' → 분. 형식 불일치 시 null */
export function parseKoreanHoursToMin(value: string): number | null {
  const m = /^(\d+)\s*시간\s*(\d+)\s*분$/.exec(value.trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** 분 → '49시간 30분' */
export function formatMinKorean(min: number): string {
  return `${Math.floor(min / 60)}시간 ${min % 60}분`;
}

/** 분 → '49:30' (H:MM) */
export function formatMinHMM(min: number): string {
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;
}

/** 점유율 표기: 1% 미만은 '<1%' (0% 오해 방지 — D 시안 자가검증 반영) */
export function formatShare(min: number, totalMin: number): string {
  if (totalMin <= 0 || min <= 0) return "0%";
  const pct = (min / totalMin) * 100;
  return pct < 1 ? "<1%" : `${Math.round(pct)}%`;
}
