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
] as const;
export type OutsrcSlug = (typeof OUTSRC_SLUGS)[number];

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
}

export const OUTSRC_PAGES: readonly OutsrcPageProfile[] = [
  { slug: 'sunghyun-jegwan', vendorKey: 'sunghyun', vendorName: '성현테크', procName: '제관', procLocSeq: 97, zones: [{ procLocSeq: 97, procName: '제관' }] },
  { slug: 'sunghyun-robot', vendorKey: 'sunghyun', vendorName: '성현테크', procName: '로봇용접', procLocSeq: 98, zones: [{ procLocSeq: 98, procName: '로봇용접' }] },
  { slug: 'dawoo-weld', vendorKey: 'dawoo', vendorName: '다우스틸', procName: '수용접', procLocSeq: 99, zones: [{ procLocSeq: 99, procName: '수용접' }] },
  { slug: 'garam-mark', vendorKey: 'garam', vendorName: '가람테크', procName: '교정마킹', procLocSeq: 100, zones: [{ procLocSeq: 100, procName: '교정마킹' }] },
  { slug: 'garam-mc', vendorKey: 'garam', vendorName: '가람테크', procName: '가공', procLocSeq: 101, zones: [{ procLocSeq: 101, procName: '가공' }] },
  { slug: 'daekyung-line', vendorKey: 'daekyung', vendorName: '대경기계', procName: '이송라인', procLocSeq: 102, zones: [{ procLocSeq: 102, procName: '이송라인' }] },
  { slug: 'dongyeon-shot', vendorKey: 'dongyeon', vendorName: '동연', procName: '쇼트하도', procLocSeq: 103, zones: [{ procLocSeq: 103, procName: '쇼트하도' }] },
  { slug: 'rebility-shot', vendorKey: 'rebility', vendorName: '리빌리티', procName: '쇼트하도', procLocSeq: 103, zones: [{ procLocSeq: 103, procName: '쇼트하도' }] },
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
  },
];

const BY_SLUG = new Map<string, OutsrcPageProfile>(
  OUTSRC_PAGES.map((p) => [p.slug, p]),
);

export function outsrcPage(slug: string | undefined): OutsrcPageProfile | null {
  if (!slug) return null;
  return BY_SLUG.get(slug) ?? null;
}
