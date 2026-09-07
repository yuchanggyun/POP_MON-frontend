/**
 * CP 붐제관 외주 전용 페이지 — 업체·구역 프로필 (서버 상수)
 *
 * 설계: `docs/superpowers/specs/2026-09-06-cp-fab-outsourcing-pages-design.md` §1.2 · §3.1-b
 *
 * ★ 이 파일의 값은 **요청에서 받지 않는다.** slug → 구역·업체 매핑이 서버 상수여야
 *   외주 세션이 자기 구역 밖 데이터에 닿지 못한다.
 *
 * 식별자가 둘이다 — 혼동하면 귀속이 깨진다:
 *   · `vendorKey` (6종, 업체)     — 섀도 테이블 `VendorKey` 컬럼에 저장된다. **절대 바꾸지 않는다.**
 *                                   바꾸면 과거 실적의 귀속이 끊긴다. 업체명이 바뀌어도 그대로 둔다.
 *   · `slug`      (8종, 업체×구역) — URL 세그먼트·세션 클레임·`EntryPath` 값. 바뀌어도 URL 만 바뀐다.
 *
 * 「업체 1 : 구역 1」이 아니다 — 성현테크(97·98)·가람테크(100·101)가 각각 2구역을 맡는다.
 */

export const OUTSRC_VENDOR_KEYS = [
  'sunghyun',
  'dawoo',
  'garam',
  'daekyung',
  'dongyeon',
  'rebility',
] as const;
export type VendorKey = (typeof OUTSRC_VENDOR_KEYS)[number];

export const OUTSRC_SLUGS = [
  'sunghyun-jegwan',
  'sunghyun-robot',
  'dawoo-weld',
  'garam-mark',
  'garam-mc',
  'daekyung-line',
  'dongyeon-shot',
  'rebility-shot',
] as const;
export type OutsrcSlug = (typeof OUTSRC_SLUGS)[number];

export interface OutsrcProfile {
  /** 슬롯 대역 계산용 인덱스(1~8). 값을 바꾸면 기존 실적의 EmpSeq 대역과 어긋난다 — 고정이다. */
  readonly idx: number;
  readonly slug: OutsrcSlug;
  readonly vendorKey: VendorKey;
  readonly vendorName: string;
  /** 이 페이지가 고정으로 보는 작업구역. (B) 구역별 페이지이므로 단수다. */
  readonly procLocSeq: number;
  readonly procName: string;
  /** 이 구역의 공정(단) 행수 — 슬롯 하한의 근거 */
  readonly procRows: number;
  /** 동시 작업 상한. 구역 공정 수 × 5. 안전 통제가 아니라 **용량 상수**다. */
  readonly slots: number;
  /**
   * 거래처 마스터 키(`_TDACust.CustSeq`) — **매입 이력으로 확정** (B-4 해소).
   * 측정: ERP-DB-MAIN / EVDM · 2026-09-07 10:56 · READ-ONLY
   *
   * 이름만으로는 갈리지 않아 `_TPUBuyingAcc` 매입 건수·최근일로 판별했다:
   *   · 다우스틸  108392(635건·2026-08-31) vs 39101(1건·2011-12-07)
   *   · 가람테크  117677(766건·2026-08-31) vs 38284(**0건**)
   *   · 동연      27043(12,498건) — 나머지 '동연' 매칭 19건은 대표자명이거나
   *               업종 무관(세탁소·의원·펌프카)
   * 나머지 3사(성현테크 109846 · 대경기계 107705 · 리빌리티 112835)는 후보가 유일하다.
   *
   * ⚠ 타입은 `number | null` 을 유지한다 — 신규 업체가 추가될 때 확정 전 상태를 표현해야 한다.
   */
  readonly custSeq: number | null;
}

/**
 * 합성 `EmpSeq` 대역의 기준값.
 * `EmpSeq = SLOT_BASE + idx × SLOT_STRIDE + 슬롯번호(1~99)`
 *
 * 왜 안전한가 [실측 2026-09-06 · ERP-DB-MAIN/EVDM · READ-ONLY]:
 *   · `_TDAEmp` 실사용 EmpSeq 1~3,518 이고 채번 카운터 `_TCOMCreateSeqMax` MaxSeq 도 3,518.
 *     신규 사원은 그 값 +1 로만 발급되므로 9,900,101 에 닿으려면 약 989만 명이 더 필요하다.
 *   · `EmpSeq >= 500,000` 은 `_TDAEmp`·`EVDM_TPDPOPDailyWorker`·`EVDM_TPDPOPVirtDailyWorker`
 *     **3곳 전부 0행**이다.
 *   · 섀도 테이블은 FK 가 없어 DB 가 막아 주지 않는다 — **이 값 규약이 유일한 방어선**이다.
 */
export const SLOT_BASE = 9_900_000;
export const SLOT_STRIDE = 100;
/** 대역당 최대 슬롯 번호. stride 가 100 이므로 99 를 넘으면 옆 업체 대역을 침범한다. */
export const SLOT_MAX_NO = 99;

/** 슬롯 배수 — 구역 공정 수 × 이 값이 동시 작업 상한이 된다 */
const SLOT_MULTIPLIER = 5;

export const OUTSRC_PROFILES: readonly OutsrcProfile[] = [
  {
    idx: 1,
    slug: 'sunghyun-jegwan',
    vendorKey: 'sunghyun',
    vendorName: '성현테크',
    procLocSeq: 97,
    procName: '제관',
    procRows: 7,
    slots: 7 * SLOT_MULTIPLIER,
    custSeq: 109846,
  },
  {
    idx: 2,
    slug: 'sunghyun-robot',
    vendorKey: 'sunghyun',
    vendorName: '성현테크',
    procLocSeq: 98,
    procName: '로봇용접',
    procRows: 6,
    slots: 6 * SLOT_MULTIPLIER,
    custSeq: 109846,
  },
  {
    idx: 3,
    slug: 'dawoo-weld',
    vendorKey: 'dawoo',
    vendorName: '다우스틸',
    procLocSeq: 99,
    procName: '수용접',
    procRows: 7,
    slots: 7 * SLOT_MULTIPLIER,
    custSeq: 108392,
  },
  {
    idx: 4,
    slug: 'garam-mark',
    vendorKey: 'garam',
    vendorName: '가람테크',
    procLocSeq: 100,
    procName: '교정마킹',
    procRows: 6,
    slots: 6 * SLOT_MULTIPLIER,
    custSeq: 117677,
  },
  {
    idx: 5,
    slug: 'garam-mc',
    vendorKey: 'garam',
    vendorName: '가람테크',
    procLocSeq: 101,
    procName: '가공',
    procRows: 6,
    slots: 6 * SLOT_MULTIPLIER,
    custSeq: 117677,
  },
  {
    idx: 6,
    slug: 'daekyung-line',
    vendorKey: 'daekyung',
    vendorName: '대경기계',
    procLocSeq: 102,
    procName: '이송라인',
    procRows: 6,
    slots: 6 * SLOT_MULTIPLIER,
    custSeq: 107705,
  },
  {
    idx: 7,
    slug: 'dongyeon-shot',
    vendorKey: 'dongyeon',
    vendorName: '동연',
    procLocSeq: 103,
    procName: '쇼트하도',
    procRows: 6,
    slots: 6 * SLOT_MULTIPLIER,
    custSeq: 27043,
  },
  {
    idx: 8,
    slug: 'rebility-shot',
    vendorKey: 'rebility',
    vendorName: '리빌리티',
    procLocSeq: 103,
    procName: '쇼트하도',
    procRows: 6,
    slots: 6 * SLOT_MULTIPLIER,
    custSeq: 112835,
  },
] as const;

const BY_SLUG = new Map<string, OutsrcProfile>(
  OUTSRC_PROFILES.map((p) => [p.slug, p]),
);

/** slug 로 프로필을 찾는다. 미등재 slug 는 null — 호출측이 404/401 로 떨어뜨린다. */
export function resolveOutsrcProfile(slug: string | undefined): OutsrcProfile | null {
  if (!slug) return null;
  return BY_SLUG.get(slug) ?? null;
}

/** 이 프로필의 슬롯 번호 n(1-base)에 해당하는 합성 EmpSeq */
export function slotEmpSeq(profile: OutsrcProfile, slotNo: number): number {
  if (!Number.isInteger(slotNo) || slotNo < 1 || slotNo > profile.slots) {
    throw new Error(
      `슬롯 번호 범위를 벗어났다: ${slotNo} (1~${profile.slots}, slug=${profile.slug})`,
    );
  }
  return SLOT_BASE + profile.idx * SLOT_STRIDE + slotNo;
}

/** 이 프로필이 쓰는 EmpSeq 전체 목록 — 슬롯 배정 시 점유 조회의 IN 절에 쓴다 */
export function slotEmpSeqs(profile: OutsrcProfile): number[] {
  return Array.from({ length: profile.slots }, (_, i) => slotEmpSeq(profile, i + 1));
}

/** 합성 EmpSeq 가 이 대역에 속하는가 — 사내 사원 번호와 섞이지 않았는지 확인용 */
export function isSlotEmpSeq(empSeq: number): boolean {
  const min = SLOT_BASE + SLOT_STRIDE + 1;
  const max = SLOT_BASE + OUTSRC_PROFILES.length * SLOT_STRIDE + SLOT_MAX_NO;
  return Number.isInteger(empSeq) && empSeq >= min && empSeq <= max;
}
