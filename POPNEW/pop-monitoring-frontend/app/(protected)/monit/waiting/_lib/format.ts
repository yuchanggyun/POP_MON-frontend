// app/(protected)/monit/waiting/_lib/format.ts
// 카드·fossil 목록 공용 표시 포맷터

/** yyyymmdd → "YY-MM-DD" (형식 불일치 시 원문, null이면 "-") */
export const formatYmd = (value: string | null): string =>
  value && /^\d{8}$/.test(value)
    ? `${value.slice(2, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`
    : (value ?? "-");
