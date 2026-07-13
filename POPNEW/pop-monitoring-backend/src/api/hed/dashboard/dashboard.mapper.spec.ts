import { buildTrend, pct, round1 } from './dashboard.mapper';

describe('dashboard.mapper', () => {
  it('buildTrend: 12개월 채움 + 당해/전년 매핑', () => {
    const rows = [
      { yr: '2026', mon: 1, cnt: 16 },
      { yr: '2026', mon: 3, cnt: 14 },
      { yr: '2025', mon: 12, cnt: 14 },
    ];
    const t = buildTrend(rows, 2026);
    expect(t).toHaveLength(12);
    expect(t[0]).toEqual({ month: 1, current: 16, previous: 0 });
    expect(t[2]).toEqual({ month: 3, current: 14, previous: 0 });
    expect(t[11]).toEqual({ month: 12, current: 0, previous: 14 });
  });

  it('pct: 정상/0분모/반올림', () => {
    expect(pct(118, 105)).toBe(112.4);
    expect(pct(0, 0)).toBeNull();
    expect(pct(1, 3)).toBe(33.3);
  });

  it('round1: null/비유한 방어', () => {
    expect(round1(44.29)).toBe(44.3);
    expect(round1(null)).toBeNull();
    expect(round1(Number.NaN)).toBeNull();
  });
});
