/**
 * 공정 매핑 정보
 * - processName: API 응답에서 사용할 고정된 키 이름
 * - title: 화면에 표시할 이름
 * - icon: 아이콘
 * - keywords: DB에서 온 processName과 매칭할 키워드 목록
 */
export const PROC_MAP = [
  {
    processName: 'driveUnitAssembly',
    title: '드라이브유닛조립',
    icon: '🔧',
    keywords: ['드라이브유닛조립', '드라이브유닛', 'DriveUnit'],
  },
  {
    processName: 'corePumpAssembly',
    title: '코어펌프조립',
    icon: '⚙️',
    keywords: ['코어펌프조립', '코어펌프', 'CorePump'],
  },
  {
    processName: 'legAssembly',
    title: '레그조립',
    icon: '🔩',
    keywords: ['레그조립', '레그', 'Leg'],
  },
  {
    processName: 'chassisModification',
    title: '샤시개조',
    icon: '🛠️',
    keywords: ['샤시개조', 'Chassis'],
  },
  {
    processName: 'mainAssembly',
    title: '메인조립',
    icon: '🏭',
    keywords: ['메인조립', '메인', 'Main'],
  },
  {
    processName: 'chassisMount',
    title: '샤시탑재',
    icon: '📦',
    keywords: ['샤시탑재', 'Mount'],
  },
  {
    processName: 'boomAssembly',
    title: '붐조립',
    icon: '🔨',
    keywords: ['붐조립', '붐', 'Boom'],
  },
  {
    processName: 'boomMount',
    title: '붐탑재',
    icon: '📦',
    keywords: ['붐탑재', 'BoomMount'],
  },
  {
    processName: 'test',
    title: '시험',
    icon: '🔬',
    keywords: ['시험', 'Test'],
  },
  {
    processName: 'accessory',
    title: '액세서리',
    icon: '✨',
    keywords: ['액세서리', 'Accessory'],
  },
  {
    processName: 'finalInspection',
    title: '완성검사',
    icon: '✓',
    keywords: ['완성검사', 'Inspection'],
  },
  {
    processName: 'confirmInspection',
    title: '확인검사',
    icon: '🔄',
    keywords: ['확인검사', 'Confirm'],
  },
  {
    processName: 'painting',
    title: '도장',
    icon: '🎨',
    keywords: ['도장', 'Paint'],
  },
  {
    processName: 'body',
    title: '바디',
    icon: '🚗',
    keywords: ['바디', 'Body'],
  },
  {
    processName: 'electric',
    title: '전기',
    icon: '⚡',
    keywords: ['전기', 'Electric'],
  },
  {
    processName: 'ladder',
    title: '사다리조립',
    icon: '🪜',
    keywords: ['사다리', 'Ladder'],
  },
  {
    processName: 'turntable',
    title: '턴테이블조립',
    icon: '🔄',
    keywords: ['턴테이블', 'Turntable'],
  },
  {
    processName: 'waterPump',
    title: '물펌프조립',
    icon: '💧',
    keywords: ['물펌프', 'WaterPump'],
  },
  {
    processName: 'breakerAssembly',
    title: '브레이커조립',
    icon: '⚡',
    keywords: ['BREAKER', '파워셀조립', 'Breaker'],
  },
  {
    processName: 'idle',
    title: '비가동',
    icon: '⏸️',
    keywords: ['비가동', 'Idle'],
  },

  // ── DR(드릴)사업부 — POP 수순공정 317~323 (2026-09-05 운영 등록) ──────────────
  // ★ 키워드를 `DR_TH_` 접두까지 붙인 **완전형**으로 쓴다.
  //   matchKeyword 는 부분문자열이고 findProcMapEntry 는 최장 키워드가 이긴다.
  //   접두를 빼면 CP 의 '메인'(mainAssembly)이 'DR_TH_메인공정'을 가로챈다 — 추가 전
  //   실측으로 확인했다(2026-09-08: DR_TH_메인공정 → mainAssembly 로 오매칭).
  //   2026-09-08 운영에서 '붐'이 CP_BP_붐탑재를 삼킨 것과 같은 유형의 사고다.
  //   회귀 감시: transformers/proc-map.dr.spec.ts
  {
    processName: 'drWorkDeviceAssembly',
    title: '작업장치조립',
    icon: '🧰',
    keywords: ['DR_TH_작업장치조립'],
  },
  {
    processName: 'drLowerProcess',
    title: '하부공정',
    icon: '🔩',
    keywords: ['DR_TH_하부공정'],
  },
  {
    processName: 'drMainProcess',
    title: '메인공정',
    icon: '🏭',
    keywords: ['DR_TH_메인공정'],
  },
  {
    processName: 'drElectricProcess',
    title: '전장공정',
    icon: '⚡',
    keywords: ['DR_TH_전장공정'],
  },
  {
    processName: 'drUpperProcess',
    title: '상부공정',
    icon: '🔨',
    keywords: ['DR_TH_상부공정'],
  },
  {
    processName: 'drShipProcess',
    title: '출하공정',
    icon: '🚚',
    keywords: ['DR_TH_출하공정'],
  },
  {
    processName: 'drEquipInspection',
    title: '장비검수',
    icon: '✅',
    keywords: ['DR_TH_장비검수'],
  },
] as const;

export type ProcMapEntry = (typeof PROC_MAP)[number];
export type ProcProcessName = ProcMapEntry['processName'];
