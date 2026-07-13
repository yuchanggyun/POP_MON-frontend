import {
  daysBetween,
  hmToMinutes,
  isValidYmd,
  minutesToMh,
  round1,
  statusNameOrFallback,
} from './worker-status.mapper';

describe('worker-status.mapper', () => {
  it('hmToMinutes: HH:MM·24h초과·공백패딩 파싱, 비정형 null', () => {
    expect(hmToMinutes('05:00')).toBe(300);
    expect(hmToMinutes('26:00')).toBe(1560); // DailyWork ToTWorkTime 실존값
    expect(hmToMinutes('03:30   ')).toBe(210); // nchar(8) 우측패딩
    expect(hmToMinutes('105:30')).toBe(6330); // H 3자리 허용
    expect(hmToMinutes('')).toBeNull();
    expect(hmToMinutes(null)).toBeNull();
    expect(hmToMinutes('5:0')).toBeNull(); // 분 2자리 아님
    expect(hmToMinutes('ab:cd')).toBeNull();
  });

  it('round1 / minutesToMh', () => {
    expect(round1(44.25)).toBe(44.3);
    expect(round1(null)).toBeNull();
    expect(minutesToMh(300)).toBe(5);
    expect(minutesToMh(287430)).toBe(4790.5); // 2026-06 FE 실측 분
    expect(minutesToMh(null)).toBe(0);
  });

  it('isValidYmd: 실존 날짜만', () => {
    expect(isValidYmd('20260713')).toBe(true);
    expect(isValidYmd('20260230')).toBe(false); // 2/30 없음
    expect(isValidYmd('2026071')).toBe(false);
    expect(isValidYmd('2026-07-13')).toBe(false);
  });

  it('daysBetween: to-from 일수 (같은 날=0)', () => {
    expect(daysBetween('20260707', '20260713')).toBe(6);
    expect(daysBetween('20260713', '20260713')).toBe(0);
    expect(daysBetween('20260713', '20260701')).toBe(-12);
    expect(daysBetween('20260101', '20260713')).toBe(193);
  });

  it('statusNameOrFallback: 이름 우선, 없으면 코드/미지정', () => {
    expect(statusNameOrFallback('작업완료', 2000278004)).toBe('작업완료');
    expect(statusNameOrFallback('', 2000278002)).toBe('2000278002');
    expect(statusNameOrFallback(null, 0)).toBe('미지정');
  });
});
