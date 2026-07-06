// app/(protected)/pop/work-entry/_lib/time.ts
// 원화면 시간 규칙 (팝업 2003750/2003806 공용 Lua 실측):
// - 내부 4자리 HHMM, 표시 HH:MM / 24:00 → 23:59 보정
// - 총투입시간(분) = 종료 − 시작, 시작<12시 AND 종료≥13시면 점심 1시간 차감

/** 'HH:MM' | 'HHMM' → [h, m] | null */
export function parseHm(v: string): [number, number] | null {
  const s = v.trim();
  const m = /^(\d{1,2}):?(\d{2})$/.exec(s);
  if (!m) return null;
  let h = Number(m[1]);
  let mm = Number(m[2]);
  if (h === 24 && mm === 0) {
    h = 23;
    mm = 59; // 원화면 보정
  }
  if (h > 23 || mm > 59) return null;
  return [h, mm];
}

export function formatHm(h: number, m: number): string {
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** 총투입시간 'HH:MM' — 규칙 위반/미완성 입력이면 '' */
export function calcTotalWorkingHour(fr: string, to: string): string {
  if (!fr.trim() || !to.trim()) return "";
  const f = parseHm(fr);
  const t = parseHm(to);
  if (!f || !t) return "";
  let minutes = t[0] * 60 + t[1] - (f[0] * 60 + f[1]);
  if (f[0] < 12 && t[0] >= 13) minutes -= 60; // 점심 차감
  if (minutes <= 0) return "";
  return formatHm(Math.floor(minutes / 60), minutes % 60);
}
