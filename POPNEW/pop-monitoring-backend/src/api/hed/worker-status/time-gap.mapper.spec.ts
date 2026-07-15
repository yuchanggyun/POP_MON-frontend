import {
  classify,
  computeFlags,
  gapOf,
  minutesToText,
  LOW_ACTIVITY_RATIO,
  STD_MINUTES,
} from './time-gap.mapper';

describe('time-gap.mapper', () => {
  it('STD_MINUTES=510 (8:30 실측 최빈값), LOW_ACTIVITY_RATIO=0.4', () => {
    expect(STD_MINUTES).toBe(510);
    expect(LOW_ACTIVITY_RATIO).toBe(0.4);
  });

  it('classify: 경계 0/509/510/511 + null(미등록)', () => {
    expect(classify(null)).toBe('missing');
    expect(classify(0)).toBe('missing'); // 실적행은 있으나 0분 → 미등록 취급
    expect(classify(1)).toBe('short');
    expect(classify(509)).toBe('short');
    expect(classify(510)).toBe('normal');
    expect(classify(511)).toBe('over');
    expect(classify(630)).toBe('over'); // 잔업 실측값
  });

  it('gapOf: 부족분 = max(0, 510 - 실적), 미등록은 510', () => {
    expect(gapOf(null)).toBe(510);
    expect(gapOf(0)).toBe(510);
    expect(gapOf(360)).toBe(150); // FE 실측 미달값
    expect(gapOf(510)).toBe(0);
    expect(gapOf(630)).toBe(0); // 초과는 부족 0
  });

  it('minutesToText: 분 → H:MM, 미등록은 -', () => {
    expect(minutesToText(510)).toBe('8:30');
    expect(minutesToText(360)).toBe('6:00');
    expect(minutesToText(630)).toBe('10:30');
    expect(minutesToText(0)).toBe('0:00');
    expect(minutesToText(null)).toBe('-');
  });

  it('computeFlags: 등록0=비근무일, 40%미만=저조(둘 다 판정은 유지)', () => {
    // FE 7/12(일) 실측: 등록 0 / 로스터 27
    expect(computeFlags(0, 27)).toEqual({ nonWorkingDay: true, lowActivity: false });
    // FE 7/11(토) 실측: 등록 1 / 로스터 27 = 3.7%
    expect(computeFlags(1, 27)).toEqual({ nonWorkingDay: false, lowActivity: true });
    // FE 7/14 실측: 25 / 27 = 93%
    expect(computeFlags(25, 27)).toEqual({ nonWorkingDay: false, lowActivity: false });
    // CP 7/14 실측: 13 / 36 = 36% → 저조 경고
    expect(computeFlags(13, 36)).toEqual({ nonWorkingDay: false, lowActivity: true });
    // AT 7/13 실측: 3 / 15 = 20% → 저조 경고(단 판정은 수행 — 평일)
    expect(computeFlags(3, 15)).toEqual({ nonWorkingDay: false, lowActivity: true });
    // 경계: 정확히 40%는 저조 아님
    expect(computeFlags(4, 10)).toEqual({ nonWorkingDay: false, lowActivity: false });
    // 로스터 0 (방어): 0으로 나누지 않음
    expect(computeFlags(0, 0)).toEqual({ nonWorkingDay: true, lowActivity: false });
  });
});
