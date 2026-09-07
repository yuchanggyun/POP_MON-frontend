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
  'kangho',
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
  'kangho',
] as const;
export type OutsrcSlug = (typeof OUTSRC_SLUGS)[number];

/** 페이지가 다루는 작업구역 하나 */
export interface OutsrcZone {
  readonly procLocSeq: number;
  /** 화면 표기용 짧은 이름 */
  readonly procName: string;
  /** `EVDM_TPDPOPLocation.ProcLocName` — 번호만 믿지 않기 위한 대조값 */
  readonly expectedLocName: string;
  /** 이 구역의 공정 수 — 슬롯 하한의 근거 */
  readonly procRows: number;
}

export interface OutsrcProfile {
  /** 슬롯 대역 계산용 인덱스(1~8). 값을 바꾸면 기존 실적의 EmpSeq 대역과 어긋난다 — 고정이다. */
  readonly idx: number;
  readonly slug: OutsrcSlug;
  readonly vendorKey: VendorKey;
  readonly vendorName: string;
  /**
   * 이 페이지가 다루는 작업구역 **집합**.
   *
   * 대부분 1개다(구역별 페이지). 강호산업만 2개인데, 절단·절단가공이 각각 **공정 1개**라
   * 페이지를 가르면 우측 표가 1행짜리 화면 둘이 된다 — 한 화면에 두 줄이면 끝날 일이다.
   *
   * ★ 요청은 이 집합 **밖의 구역을 주장할 수 없다.** 구역이 1개일 때와 보장이 같고
   *   허용 목록만 길어질 뿐이다.
   */
  readonly zones: readonly OutsrcZone[];
  /** 대표 구역(= `zones[0]`). 구역이 하나인 페이지에서는 그 구역이다. */
  readonly procLocSeq: number;
  /**
   * 그 구역의 등록명(`EVDM_TPDPOPLocation.ProcLocName`).
   *
   * ★ 번호만 믿지 않기 위한 것이다. 구역은 **다른 세션이 등록**하며 우리가 번호를 정하지
   *   않는다. 예상과 다른 번호로 등록되면 이 페이지는 엉뚱한 구역을 보게 되는데,
   *   번호만으로는 그 사실을 알 수 없다 — 이름을 함께 확인해야 알 수 있다.
   *   {@link OutsrcRepository.fetchZoneNames} 로 대조한다.
   */
  readonly expectedLocName: string;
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
   * 강호산업 117795 — 측정: ERP-DB-MAIN / EVDM · 2026-09-07 17:5x · READ-ONLY.
   * 동명 2건이라 거래 이력으로 갈랐다:
   *   · 117795(나현숙) 납품 99건·발주 160건, 최근 **2026-08-28** — 기존 외주 6사와 같은 수준
   *   · 60035(김형덕) 납품 **0건**·발주 **0건** — 사문 거래처
   * ('강호' 매칭 30건 중 나머지는 대표자명이거나 업종 무관: 치킨·백정·호텔·주유소)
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
    zones: [
      { procLocSeq: 97, procName: '제관', expectedLocName: 'CP_붐제관_제관', procRows: 7 },
    ],
    procLocSeq: 97,
    expectedLocName: 'CP_붐제관_제관',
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
    zones: [
      { procLocSeq: 98, procName: '로봇용접', expectedLocName: 'CP_붐제관_로봇용접', procRows: 6 },
    ],
    procLocSeq: 98,
    expectedLocName: 'CP_붐제관_로봇용접',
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
    zones: [
      { procLocSeq: 99, procName: '수용접', expectedLocName: 'CP_붐제관_수용접', procRows: 7 },
    ],
    procLocSeq: 99,
    expectedLocName: 'CP_붐제관_수용접',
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
    zones: [
      { procLocSeq: 100, procName: '교정마킹', expectedLocName: 'CP_붐제관_교정마킹', procRows: 6 },
    ],
    procLocSeq: 100,
    expectedLocName: 'CP_붐제관_교정마킹',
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
    zones: [
      { procLocSeq: 101, procName: '가공', expectedLocName: 'CP_붐제관_가공', procRows: 6 },
    ],
    procLocSeq: 101,
    expectedLocName: 'CP_붐제관_가공',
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
    zones: [
      { procLocSeq: 102, procName: '이송라인', expectedLocName: 'CP_붐제관_이송라인', procRows: 6 },
    ],
    procLocSeq: 102,
    expectedLocName: 'CP_붐제관_이송라인',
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
    zones: [
      { procLocSeq: 103, procName: '쇼트하도', expectedLocName: 'CP_붐제관_쇼트하도', procRows: 6 },
    ],
    procLocSeq: 103,
    expectedLocName: 'CP_붐제관_쇼트하도',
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
    zones: [
      { procLocSeq: 103, procName: '쇼트하도', expectedLocName: 'CP_붐제관_쇼트하도', procRows: 6 },
    ],
    procLocSeq: 103,
    expectedLocName: 'CP_붐제관_쇼트하도',
    procName: '쇼트하도',
    procRows: 6,
    slots: 6 * SLOT_MULTIPLIER,
    custSeq: 112835,
  },
  /*
   * 강호산업 2구역 — 2026-09-07 추가.
   *
   * ⚠ **구역·공정타입은 다른 세션이 템플릿(TS75)에 등록 중**이며, 이 파일을 쓴 시점에는
   *   운영에 없었다(실측 2026-09-07 17:4x: `EVDM_TPDPOPProcType` 325~331 만 존재,
   *   `EVDM_TPDPOPLocation.ProcLocSeq` 최대 **103**).
   *   104·105 는 **다음 번호라는 예상**이지 확인된 값이 아니다.
   *   → `expectedLocName` 대조로 fail-closed 한다(등록 전이면 화면이 이유를 말한다).
   *     등록이 끝나면 `outsrc_kangho/verify_zones.py` 로 확정하고, 다르면 여기를 고친다.
   *
   * ✅ 등록 확인 완료 (2026-09-07 23:30, ERP-DB-MAIN/EVDM · READ-ONLY):
   *   구역 104·105 · ProcType 332·333 · **별도 템플릿 TS76 `CP_붐제관_절단_2609`** · 지시 13건.
   *   구역 번호는 예상과 일치했다.
   *
   * ★ `procRows` 는 **1** 이다 — 절단·절단가공은 각각 공정이 1개이고 `IsLastProc=1` 이다.
   *   제관 7구역처럼 단(段)별로 쪼개지지 않는다. 호기 전체에 한 번 일어나는 작업이다.
   */
  {
    idx: 9,
    slug: 'kangho',
    vendorKey: 'kangho',
    vendorName: '강호산업',
    // 한 업체가 두 공정을 이어서 맡는다. 각 구역이 공정 1개뿐이라 페이지를 가르면
    // 우측 표가 1행짜리 화면 둘이 된다 — 합쳐서 두 줄로 둔다.
    // ⚠ 담당은 공정별로 다르다(현업 확인) — 화면이 구역을 구분해 보여야 하고,
    //   기본 선택을 두지 않아 실수로 남의 공정을 누르지 않게 한다.
    zones: [
      { procLocSeq: 104, procName: '절단', expectedLocName: 'CP_붐제관_절단', procRows: 1 },
      { procLocSeq: 105, procName: '절단가공', expectedLocName: 'CP_붐제관_절단가공', procRows: 1 },
    ],
    procLocSeq: 104,
    expectedLocName: 'CP_붐제관_절단',
    procName: '절단·절단가공',
    procRows: 2,
    slots: 2 * SLOT_MULTIPLIER,
    custSeq: 117795,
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
