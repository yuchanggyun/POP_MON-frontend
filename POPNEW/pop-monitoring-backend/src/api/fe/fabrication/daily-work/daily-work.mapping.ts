/**
 * 제관 공정존/단/상태 매핑 (2026-07-06 실DB EVDM_TPDPOPBaseProcess 기준).
 * BaseProcess.ProcName 'FE_제관_{1~6}단-{공정}' 접미 → 화면 공정존.
 * 표준 daily SP는 제관을 명시 제외(NOT LIKE '%사다리제관%'/'%굴절붐%제관%')하므로
 * 이 모듈은 기초 테이블 직조회 결과를 이 규칙으로 그룹핑한다.
 */

export const STATUS_LABELS: Record<number, string> = {
  2000278001: '작업중',
  2000278002: '작업중단',
  2000278003: '퇴근',
  2000278004: '작업완료',
  2000278005: '작업대기',
};

const ZONE_RULES: Array<[RegExp, string]> = [
  [/\[준비\]\s*서브작업/, '서브작업'],
  [/\[준비\]\s*파이프 절단작업/, '파이프 절단'],
  [/단품취부/, '단품취부'],
  [/단품 용접작업/, '단품용접'],
  [/본용접/, '본용접'],
  [/사상 및 수정작업/, '사상 및 수정작업'],
  [/화염교정작업/, '화염교정'],
  [/가조립 및 승강기레일 용접/, '가조립 레일용접'],
  [/자주검사/, '자주검사'],
];

export function resolveZone(procName: string): string {
  for (const [re, zone] of ZONE_RULES) {
    if (re.test(procName)) return zone;
  }
  // 사다리제관/굴절붐 제관 등 구형 통합공정 (데이터 유실 방지)
  return '기타 제관';
}

export function resolveDan(procName: string): string {
  const m = procName.match(/FE_제관_(\d)단/);
  if (m) return `${m[1]}단`;
  if (/보조레일/.test(procName)) return '보조레일';
  if (/FE_제관_전체/.test(procName)) return '전체';
  return '';
}
