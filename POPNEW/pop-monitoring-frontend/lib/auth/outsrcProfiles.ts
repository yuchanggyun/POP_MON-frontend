/**
 * CP 붐제관 외주 페이지 — 프런트 프로필 (URL·표시용)
 *
 * ★ 여기 있는 것은 **URL 과 라벨뿐**이다. 구역·업체 귀속의 정본은 백엔드 상수이며
 *   (`src/api/outsrc/outsrc.profiles.ts`), 세션에 넣는 값도 서버가 정한다.
 *   프런트가 `procLocSeq` 를 서버로 보내는 일은 없다 — 보내도 400 이다.
 */

export const OUTSRC_SLUGS = [
  'sunghyun-jegwan',
  'sunghyun-robot',
  'dawoo-weld',
  'garam-mark',
  'garam-mc',
  'daekyung-line',
  'dongyeon-shot',
  'rebility-shot',
  'kangho',
  // 프레임제관(초평공장) — 2026-09-08 추가. 설계 docs/superpowers/specs/2026-09-07-cp-frame-fab-design.md §7
  'daekyung-fr-jegwan',
  'dongyeon-fr-shot',
  'daekyung-fr-pedweld',
  'garam-fr-pedmc',
  'daekyung-fr-structure',
  'daekyung-fr-frameweld',
  'dongyeon-fr-paint',
  'daekyung-fr-final',
] as const;
export type OutsrcSlug = (typeof OUTSRC_SLUGS)[number];

/** 붐제관(진천) / 프레임제관(초평). 구역 집합·현황표 열·단 표시가 이 값으로 갈린다. */
export type OutsrcFamily = 'boom' | 'frame';
/** ERP 에는 공장 축이 없어 라벨로만 둔다. */
export type OutsrcPlant = '진천' | '초평';

/** 페이지가 다루는 작업구역 하나 */
export interface OutsrcPageZone {
  procLocSeq: number;
  procName: string;
}

export interface OutsrcPageProfile {
  slug: OutsrcSlug;
  vendorKey: string;
  vendorName: string;
  /** 화면 제목용 표기(구역이 여럿이면 합쳐 쓴다) */
  procName: string;
  /** 대표 구역 = zones[0] */
  procLocSeq: number;
  /**
   * 이 페이지가 다루는 구역. 대부분 1개이고 강호산업만 2개다 —
   * 절단·절단가공이 각각 공정 1개라 가르면 1행짜리 화면이 둘이 된다.
   */
  zones: readonly OutsrcPageZone[];
  /**
   * 붐제관(진천) / 프레임제관(초평). 구역 집합·현황표 열·단 표시가 이 값으로 갈린다.
   * 2026-09-08 추가 — 프레임제관 8구역 도입 전에는 전부 암묵적으로 'boom' 이었다.
   */
  family: OutsrcFamily;
  plant: OutsrcPlant;
}

export const OUTSRC_PAGES: readonly OutsrcPageProfile[] = [
  { slug: 'sunghyun-jegwan', vendorKey: 'sunghyun', vendorName: '성현테크', procName: '제관', procLocSeq: 97, zones: [{ procLocSeq: 97, procName: '제관' }], family: 'boom', plant: '진천' },
  { slug: 'sunghyun-robot', vendorKey: 'sunghyun', vendorName: '성현테크', procName: '로봇용접', procLocSeq: 98, zones: [{ procLocSeq: 98, procName: '로봇용접' }], family: 'boom', plant: '진천' },
  { slug: 'dawoo-weld', vendorKey: 'dawoo', vendorName: '다우스틸', procName: '수용접', procLocSeq: 99, zones: [{ procLocSeq: 99, procName: '수용접' }], family: 'boom', plant: '진천' },
  { slug: 'garam-mark', vendorKey: 'garam', vendorName: '가람테크', procName: '교정마킹', procLocSeq: 100, zones: [{ procLocSeq: 100, procName: '교정마킹' }], family: 'boom', plant: '진천' },
  { slug: 'garam-mc', vendorKey: 'garam', vendorName: '가람테크', procName: '가공', procLocSeq: 101, zones: [{ procLocSeq: 101, procName: '가공' }], family: 'boom', plant: '진천' },
  { slug: 'daekyung-line', vendorKey: 'daekyung', vendorName: '대경기계', procName: '이송라인', procLocSeq: 102, zones: [{ procLocSeq: 102, procName: '이송라인' }], family: 'boom', plant: '진천' },
  { slug: 'dongyeon-shot', vendorKey: 'dongyeon', vendorName: '동연', procName: '쇼트하도', procLocSeq: 103, zones: [{ procLocSeq: 103, procName: '쇼트하도' }], family: 'boom', plant: '진천' },
  { slug: 'rebility-shot', vendorKey: 'rebility', vendorName: '리빌리티', procName: '쇼트하도', procLocSeq: 103, zones: [{ procLocSeq: 103, procName: '쇼트하도' }], family: 'boom', plant: '진천' },
  // 강호산업 — 한 업체가 두 공정을 이어서 맡는다. 각 구역이 공정 1개뿐이라
  // 페이지를 가르면 우측 표가 1행짜리 화면 둘이 된다 → 한 페이지에 두 구역.
  // 담당은 공정별로 다르므로 화면이 구역을 구분해 보이고, 기본 선택을 두지 않는다.
  {
    slug: 'kangho',
    vendorKey: 'kangho',
    vendorName: '강호산업',
    procName: '절단·절단가공',
    procLocSeq: 104,
    zones: [
      { procLocSeq: 104, procName: '절단' },
      { procLocSeq: 105, procName: '절단가공' },
    ],
    family: 'boom',
    plant: '진천',
  },
  // 프레임제관(초평공장) 8구역 — 2026-09-08 추가. 설계 docs/superpowers/specs/2026-09-07-cp-frame-fab-design.md §7
  // vendorKey 는 기존 daekyung·dongyeon·garam 을 재사용한다(신설 금지) — 백엔드 outsrc.profiles.ts 와 동일.
  { slug: 'daekyung-fr-jegwan', vendorKey: 'daekyung', vendorName: '대경기계', procName: '제관', procLocSeq: 106, zones: [{ procLocSeq: 106, procName: '제관' }], family: 'frame', plant: '초평' },
  { slug: 'dongyeon-fr-shot', vendorKey: 'dongyeon', vendorName: '동연', procName: '내부쇼트', procLocSeq: 107, zones: [{ procLocSeq: 107, procName: '내부쇼트' }], family: 'frame', plant: '초평' },
  { slug: 'daekyung-fr-pedweld', vendorKey: 'daekyung', vendorName: '대경기계', procName: '페데스탈용접', procLocSeq: 108, zones: [{ procLocSeq: 108, procName: '페데스탈용접' }], family: 'frame', plant: '초평' },
  { slug: 'garam-fr-pedmc', vendorKey: 'garam', vendorName: '가람테크', procName: '페데스탈가공', procLocSeq: 109, zones: [{ procLocSeq: 109, procName: '페데스탈가공' }], family: 'frame', plant: '초평' },
  { slug: 'daekyung-fr-structure', vendorKey: 'daekyung', vendorName: '대경기계', procName: '스트럭쳐', procLocSeq: 110, zones: [{ procLocSeq: 110, procName: '스트럭쳐' }], family: 'frame', plant: '초평' },
  { slug: 'daekyung-fr-frameweld', vendorKey: 'daekyung', vendorName: '대경기계', procName: '프레임용접', procLocSeq: 111, zones: [{ procLocSeq: 111, procName: '프레임용접' }], family: 'frame', plant: '초평' },
  { slug: 'dongyeon-fr-paint', vendorKey: 'dongyeon', vendorName: '동연', procName: '도장', procLocSeq: 112, zones: [{ procLocSeq: 112, procName: '도장' }], family: 'frame', plant: '초평' },
  { slug: 'daekyung-fr-final', vendorKey: 'daekyung', vendorName: '대경기계', procName: '파이널', procLocSeq: 113, zones: [{ procLocSeq: 113, procName: '파이널' }], family: 'frame', plant: '초평' },
];

const BY_SLUG = new Map<string, OutsrcPageProfile>(
  OUTSRC_PAGES.map((p) => [p.slug, p]),
);

export function outsrcPage(slug: string | undefined): OutsrcPageProfile | null {
  if (!slug) return null;
  return BY_SLUG.get(slug) ?? null;
}
