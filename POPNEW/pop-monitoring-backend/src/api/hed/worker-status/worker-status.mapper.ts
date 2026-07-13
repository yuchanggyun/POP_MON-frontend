/** 순수 함수 — 인원별 생산현황 파싱/집계. SQL 밖 로직만 (READ-ONLY 화면) */

/** 'H{1,3}:MM'(우측공백 허용) → 분. 비정형은 null */
export const hmToMinutes = (raw: string | null | undefined): number | null => {
  const m = /^(\d{1,3}):(\d{2})$/.exec((raw ?? '').trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
};

export const round1 = (v: number | null | undefined): number | null =>
  v == null || Number.isNaN(v) ? null : Math.round(v * 10) / 10;

/** 분 → Mh(시간, 소수1). null은 0 */
export const minutesToMh = (min: number | null | undefined): number =>
  round1((min ?? 0) / 60) ?? 0;

/** 'YYYYMMDD' 실존 날짜 검증 */
export const isValidYmd = (s: string): boolean => {
  if (!/^\d{8}$/.test(s)) return false;
  const y = Number(s.slice(0, 4));
  const mo = Number(s.slice(4, 6));
  const d = Number(s.slice(6, 8));
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return (
    dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d
  );
};

/** YYYYMMDD 간 일수 (to - from) */
export const daysBetween = (from: string, to: string): number => {
  const p = (s: string) =>
    Date.UTC(Number(s.slice(0, 4)), Number(s.slice(4, 6)) - 1, Number(s.slice(6, 8)));
  return Math.round((p(to) - p(from)) / 86_400_000);
};

/** WorkStatus 디코딩 폴백 — _TDAUMinor 미매칭 시 코드 문자열, 0은 미지정 */
export const statusNameOrFallback = (
  name: string | null | undefined,
  code: number,
): string => {
  const n = (name ?? '').trim();
  if (n) return n;
  return code === 0 ? '미지정' : String(code);
};
