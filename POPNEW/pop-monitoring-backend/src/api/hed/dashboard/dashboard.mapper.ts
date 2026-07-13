export interface TrendRow {
  yr: string;
  mon: number;
  cnt: number;
}
export interface TrendPoint {
  month: number;
  current: number;
  previous: number;
}

/** 완성 월별 raw rows → 1~12월 채움 + 당해(current)/전년(previous) 매핑 */
export function buildTrend(rows: TrendRow[], year: number): TrendPoint[] {
  const cur = String(year);
  const prev = String(year - 1);
  const points: TrendPoint[] = [];
  for (let m = 1; m <= 12; m++) {
    points.push({
      month: m,
      current: rows.find((r) => r.yr === cur && r.mon === m)?.cnt ?? 0,
      previous: rows.find((r) => r.yr === prev && r.mon === m)?.cnt ?? 0,
    });
  }
  return points;
}

export function round1(x: number | null | undefined): number | null {
  if (x == null || !Number.isFinite(x)) return null;
  return Math.round(x * 10) / 10;
}

export function pct(num: number, den: number): number | null {
  if (!den) return null;
  return round1((num / den) * 100);
}
