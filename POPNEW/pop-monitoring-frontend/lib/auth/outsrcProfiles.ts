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
  'kangho-cut',
  'kangho-cutmc',
] as const;
export type OutsrcSlug = (typeof OUTSRC_SLUGS)[number];

export interface OutsrcPageProfile {
  slug: OutsrcSlug;
  vendorKey: string;
  vendorName: string;
  procName: string;
  procLocSeq: number;
}

export const OUTSRC_PAGES: readonly OutsrcPageProfile[] = [
  { slug: 'sunghyun-jegwan', vendorKey: 'sunghyun', vendorName: '성현테크', procName: '제관', procLocSeq: 97 },
  { slug: 'sunghyun-robot', vendorKey: 'sunghyun', vendorName: '성현테크', procName: '로봇용접', procLocSeq: 98 },
  { slug: 'dawoo-weld', vendorKey: 'dawoo', vendorName: '다우스틸', procName: '수용접', procLocSeq: 99 },
  { slug: 'garam-mark', vendorKey: 'garam', vendorName: '가람테크', procName: '교정마킹', procLocSeq: 100 },
  { slug: 'garam-mc', vendorKey: 'garam', vendorName: '가람테크', procName: '가공', procLocSeq: 101 },
  { slug: 'daekyung-line', vendorKey: 'daekyung', vendorName: '대경기계', procName: '이송라인', procLocSeq: 102 },
  { slug: 'dongyeon-shot', vendorKey: 'dongyeon', vendorName: '동연', procName: '쇼트하도', procLocSeq: 103 },
  { slug: 'rebility-shot', vendorKey: 'rebility', vendorName: '리빌리티', procName: '쇼트하도', procLocSeq: 103 },
  // 강호산업 — 구역 104·105 는 **다른 세션의 템플릿 등록 결과를 기다리는 예상값**이다.
  // 서버가 등록명(`CP_붐제관_절단`/`_절단가공`)을 대조해 fail-closed 하므로,
  // 번호가 다르면 화면이 조용히 남의 구역을 보여 주는 대신 그 사실을 말한다.
  { slug: 'kangho-cut', vendorKey: 'kangho', vendorName: '강호산업', procName: '절단', procLocSeq: 104 },
  { slug: 'kangho-cutmc', vendorKey: 'kangho', vendorName: '강호산업', procName: '절단가공', procLocSeq: 105 },
];

const BY_SLUG = new Map<string, OutsrcPageProfile>(
  OUTSRC_PAGES.map((p) => [p.slug, p]),
);

export function outsrcPage(slug: string | undefined): OutsrcPageProfile | null {
  if (!slug) return null;
  return BY_SLUG.get(slug) ?? null;
}
