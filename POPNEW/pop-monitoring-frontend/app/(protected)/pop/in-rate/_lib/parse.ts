// app/(protected)/pop/in-rate/_lib/parse.ts
// InRate 원문 파싱: '■■■■■■■■■■ 100.0% ' → { blocks: 10, pct: 100 }
// 원화면 Lua 규칙과 동일하게 % 숫자를 파싱하고, 막대(■) 개수는 원문 그대로 센다.

export type ParsedRate = {
  /** 원문 '■' 개수 (0~10) — ERP 막대 재현용 */
  blocks: number;
  /** 백분율 숫자 (0~100) */
  pct: number;
};

export function parseInRate(raw: string | null | undefined): ParsedRate | null {
  if (!raw) return null;
  const m = raw.match(/(\d+(?:\.\d+)?)\s*%/);
  if (!m) return null;
  return {
    blocks: (raw.match(/■/g) ?? []).length,
    pct: Number(m[1]),
  };
}

/** Lua 후처리와 동일: 완료율 100% 여부 (녹색 #19CB1D 적용 기준) */
export function isComplete(rate: ParsedRate | null): boolean {
  return rate !== null && rate.pct === 100;
}
