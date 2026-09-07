import {
  OUTSRC_PROFILES,
  OUTSRC_SLUGS,
  OUTSRC_VENDOR_KEYS,
  SLOT_BASE,
  SLOT_MAX_NO,
  SLOT_STRIDE,
  isSlotEmpSeq,
  resolveOutsrcProfile,
  slotEmpSeq,
  slotEmpSeqs,
} from './outsrc.profiles';

/**
 * 프로필 상수의 불변식을 기계로 강제한다.
 * 이 값들은 손으로 유지되므로, 한 줄 고칠 때 옆 업체 대역을 침범하거나
 * 사내 사원 번호와 겹치는 것을 사람이 알아채기 어렵다.
 */
describe('외주 프로필 상수 — 대역·매핑 불변식', () => {
  it('slug 는 9종이고 전부 유일하다 — 강호산업은 2구역을 한 페이지에서 다룬다', () => {
    expect(OUTSRC_PROFILES).toHaveLength(9);
    const slugs = OUTSRC_PROFILES.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(9);
    expect([...slugs].sort()).toEqual([...OUTSRC_SLUGS].sort());
  });

  it('vendorKey 는 7종이다 — 성현테크·가람테크·강호산업이 2구역씩 맡는다', () => {
    const keys = new Set(OUTSRC_PROFILES.map((p) => p.vendorKey));
    expect(keys.size).toBe(7);
    expect([...keys].sort()).toEqual([...OUTSRC_VENDOR_KEYS].sort());
    const bySunghyun = OUTSRC_PROFILES.filter((p) => p.vendorKey === 'sunghyun');
    const byGaram = OUTSRC_PROFILES.filter((p) => p.vendorKey === 'garam');
    expect(bySunghyun.map((p) => p.procLocSeq).sort()).toEqual([97, 98]);
    expect(byGaram.map((p) => p.procLocSeq).sort()).toEqual([100, 101]);
    // 강호는 페이지가 하나이고 그 페이지가 두 구역을 다룬다
    const byKangho = OUTSRC_PROFILES.filter((p) => p.vendorKey === 'kangho');
    expect(byKangho).toHaveLength(1);
    expect(byKangho[0].zones.map((z) => z.procLocSeq)).toEqual([104, 105]);
  });

  it('idx 는 1..9 이고 중복이 없다 — 대역 계산의 축이다', () => {
    const idxs = OUTSRC_PROFILES.map((p) => p.idx).sort((a, b) => a - b);
    expect(idxs).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('구역은 97~105 안에 있고, 103 만 두 업체가 공유한다', () => {
    const locs = OUTSRC_PROFILES.flatMap((p) => p.zones.map((z) => z.procLocSeq));
    for (const loc of locs) expect(loc).toBeGreaterThanOrEqual(97);
    for (const loc of locs) expect(loc).toBeLessThanOrEqual(105);
    const shared = locs.filter((l, _i, arr) => arr.filter((x) => x === l).length > 1);
    expect(new Set(shared)).toEqual(new Set([103]));
  });

  it('slots 는 구역 공정 수 이상이고 대역 상한(99)을 넘지 않는다', () => {
    for (const p of OUTSRC_PROFILES) {
      expect(p.slots).toBeGreaterThanOrEqual(p.procRows);
      expect(p.slots).toBeLessThanOrEqual(SLOT_MAX_NO);
    }
  });

  it('슬롯 합계는 260 이다 (7·6·7·6·6·6·6·6·2 × 5) — 강호는 두 구역 합쳐 공정 2개다', () => {
    const total = OUTSRC_PROFILES.reduce((s, p) => s + p.slots, 0);
    expect(total).toBe(260);
    // 대역 용량 9 × 99 = 891 → 여유 631
    expect(OUTSRC_PROFILES.length * SLOT_MAX_NO - total).toBe(631);
  });

  it('업체별 슬롯은 구역별 값의 합으로 자동 결정된다', () => {
    const sum = (key: string) =>
      OUTSRC_PROFILES.filter((p) => p.vendorKey === key).reduce((s, p) => s + p.slots, 0);
    expect(sum('sunghyun')).toBe(65);
    expect(sum('garam')).toBe(60);
  });

  it('슬롯 EmpSeq 대역이 업체 간에 겹치지 않는다', () => {
    const seen = new Map<number, string>();
    for (const p of OUTSRC_PROFILES) {
      for (const empSeq of slotEmpSeqs(p)) {
        const prev = seen.get(empSeq);
        if (prev) {
          throw new Error(`EmpSeq ${empSeq} 가 ${prev} 와 ${p.slug} 에서 겹친다`);
        }
        seen.set(empSeq, p.slug);
      }
    }
    expect(seen.size).toBe(260);
  });

  it('모든 슬롯 EmpSeq 가 안전 임계(500,000) 위에 있다 — 사내 사원과 섞이지 않는다', () => {
    for (const p of OUTSRC_PROFILES) {
      for (const empSeq of slotEmpSeqs(p)) {
        expect(empSeq).toBeGreaterThanOrEqual(500_000);
        expect(isSlotEmpSeq(empSeq)).toBe(true);
      }
    }
    // 운영 실사용 최대치(3,518)와 신규 채번은 이 대역에 닿지 않는다
    expect(isSlotEmpSeq(3_518)).toBe(false);
    expect(isSlotEmpSeq(3_519)).toBe(false);
    expect(isSlotEmpSeq(0)).toBe(false);
  });

  it('슬롯 번호는 대역 공식대로 계산된다', () => {
    const first = OUTSRC_PROFILES[0];
    expect(first.slug).toBe('sunghyun-jegwan');
    expect(slotEmpSeq(first, 1)).toBe(SLOT_BASE + SLOT_STRIDE + 1); // 9,900,101
    expect(slotEmpSeq(first, first.slots)).toBe(9_900_135);
    const last = OUTSRC_PROFILES[7];
    expect(slotEmpSeq(last, 1)).toBe(9_900_801);
    expect(slotEmpSeq(last, last.slots)).toBe(9_900_830);
  });

  it('슬롯 범위를 벗어난 번호는 던진다 — 옆 대역 침범 차단', () => {
    const p = OUTSRC_PROFILES[0];
    expect(() => slotEmpSeq(p, 0)).toThrow();
    expect(() => slotEmpSeq(p, p.slots + 1)).toThrow();
    expect(() => slotEmpSeq(p, 1.5)).toThrow();
  });

  it('미등재 slug 는 null 이다 — 임의 URL 로 세션이 발급되지 않는다', () => {
    expect(resolveOutsrcProfile('sunghyun-jegwan')?.procLocSeq).toBe(97);
    expect(resolveOutsrcProfile('sunghyun')).toBeNull();
    expect(resolveOutsrcProfile('')).toBeNull();
    expect(resolveOutsrcProfile(undefined)).toBeNull();
    expect(resolveOutsrcProfile('cp-fab')).toBeNull();
    expect(resolveOutsrcProfile('../admin')).toBeNull();
  });

  it('EntryPath 최장 경로가 NVARCHAR(60) 안에 들어간다', () => {
    const longest = OUTSRC_PROFILES.map(
      (p) => `/pop/outsourcing/${p.slug}/status`,
    ).sort((a, b) => b.length - a.length)[0];
    expect(longest).toBe('/pop/outsourcing/sunghyun-jegwan/status');
    expect(longest.length).toBeLessThanOrEqual(60);
  });

  it('vendorKey 가 NVARCHAR(20) 안에 들어간다', () => {
    for (const k of OUTSRC_VENDOR_KEYS) expect(k.length).toBeLessThanOrEqual(20);
  });

  it('CustSeq 가 전건 확정돼 있다 (B-4 해소)', () => {
    for (const p of OUTSRC_PROFILES) {
      expect(p.custSeq).not.toBeNull();
      expect(Number.isInteger(p.custSeq)).toBe(true);
      expect(p.custSeq as number).toBeGreaterThan(0);
    }
  });

  it('🔴 같은 업체는 같은 CustSeq 다 — 2구역 업체가 갈리면 정산이 쪼개진다', () => {
    const byVendor = new Map<string, Set<number | null>>();
    for (const p of OUTSRC_PROFILES) {
      const set = byVendor.get(p.vendorKey) ?? new Set();
      set.add(p.custSeq);
      byVendor.set(p.vendorKey, set);
    }
    for (const [vendor, seqs] of byVendor) {
      expect(`${vendor}:${seqs.size}`).toBe(`${vendor}:1`);
    }
    // 실측 확정값 (매입 이력 기준, 2026-09-07)
    const of = (k: string) =>
      OUTSRC_PROFILES.find((p) => p.vendorKey === k)?.custSeq;
    expect(of('sunghyun')).toBe(109846);
    expect(of('dawoo')).toBe(108392);
    expect(of('garam')).toBe(117677);
    expect(of('daekyung')).toBe(107705);
    expect(of('dongyeon')).toBe(27043);
    expect(of('rebility')).toBe(112835);
  });

  it('CustSeq 가 서로 다른 업체끼리 겹치지 않는다', () => {
    const seqs = [...new Set(OUTSRC_PROFILES.map((p) => p.custSeq))];
    expect(seqs).toHaveLength(7);
  });
});

describe('강호산업 2구역 (2026-09-07 추가)', () => {
  const KANGHO = OUTSRC_PROFILES.filter((p) => p.vendorKey === 'kangho');

  it('페이지는 하나이고 구역이 둘이다', () => {
    expect(KANGHO.map((p) => p.slug)).toEqual(['kangho']);
    expect(KANGHO[0].zones.map((z) => z.procName)).toEqual(['절단', '절단가공']);
  });

  it('같은 거래처(117795)를 쓴다 — 동명 60035 는 거래 0건인 사문 거래처다', () => {
    expect(new Set(KANGHO.map((p) => p.custSeq))).toEqual(new Set([117795]));
  });

  it('🔴 구역마다 등록명을 갖는다 — 번호는 우리가 정하지 않는다', () => {
    expect(KANGHO[0].zones.map((z) => z.expectedLocName)).toEqual([
      'CP_붐제관_절단',
      'CP_붐제관_절단가공',
    ]);
  });

  it('🔴 모든 프로필의 등록명이 채워져 있다', () => {
    for (const p of OUTSRC_PROFILES) {
      for (const z of p.zones) expect(z.expectedLocName).toMatch(/^CP_붐제관_/);
    }
  });

  it('🔴 슬롯 대역이 기존 8종과 겹치지 않는다', () => {
    const bands = OUTSRC_PROFILES.map((p) => p.idx);
    expect(new Set(bands).size).toBe(OUTSRC_PROFILES.length);
  });
});
