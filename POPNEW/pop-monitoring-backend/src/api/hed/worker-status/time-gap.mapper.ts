/** 순수 함수 — 시간 누락 판정. 기준시간은 ERP 마스터 사망으로 상수(설계 §3) */

/** 정규 근무시간(분). 08:30~18:00 − 휴게 1h = 8:30. 3사업부 공통 실측 최빈값 */
export const STD_MINUTES = 510;

/** 등록률이 이 비율 미만이면 '부분 가동(특근·휴일 추정)' 경고 — 판정은 유지 */
export const LOW_ACTIVITY_RATIO = 0.4;

export type GapStatus = 'missing' | 'short' | 'normal' | 'over';

/** 당일 실적(분) → 상태. null(실적행 없음) 및 0분은 미등록 */
export const classify = (minutes: number | null): GapStatus => {
  const m = minutes ?? 0;
  if (m <= 0) return 'missing';
  if (m < STD_MINUTES) return 'short';
  if (m === STD_MINUTES) return 'normal';
  return 'over';
};

/** 부족분(분) = max(0, 510 − 실적) */
export const gapOf = (minutes: number | null): number =>
  Math.max(0, STD_MINUTES - (minutes ?? 0));

/** 분 → 'H:MM'. 미등록(null)은 '-' */
export const minutesToText = (minutes: number | null): string => {
  if (minutes == null) return '-';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}:${String(m).padStart(2, '0')}`;
};

/**
 * 근무일 가드 (설계 §5, 결정 #6).
 * - 등록 0명 → 비근무일 확정(판정 보류)
 * - 0 < 등록 < 로스터×0.4 → 저조 경고만 (목록·판정은 그대로 — 데이터 은폐 없음)
 */
export const computeFlags = (
  registeredCount: number,
  rosterCount: number,
): { nonWorkingDay: boolean; lowActivity: boolean } => {
  if (registeredCount <= 0) return { nonWorkingDay: true, lowActivity: false };
  const lowActivity =
    rosterCount > 0 && registeredCount < rosterCount * LOW_ACTIVITY_RATIO;
  return { nonWorkingDay: false, lowActivity };
};
