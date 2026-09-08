import { describe, it, expect } from 'vitest';
import { decideAccess, outsrcPayload, outsrcSlugFromPath } from './access';
import type { SessionPayload } from './session';
import { OUTSRC_PAGES, OUTSRC_SLUGS } from './outsrcProfiles';

/**
 * 외주 페이지 접근 판정.
 *
 * 이 설계에는 로그인이 없다 — URL 이 곧 자격증명이다. 어떤 경로가 세션을 발급받는지가
 * 곧 보안 경계이므로, 정규식 한 줄이 넓어지면 그대로 사고가 된다.
 */

const login: SessionPayload = {
  userSeq: 603,
  userName: '관리자',
  userType: null,
  empSeq: 1,
};
const kiosk: SessionPayload = { ...login, kiosk: 'cp-fab' };
const outsrc = (slug: string): SessionPayload => {
  const p = OUTSRC_PAGES.find((x) => x.slug === slug)!;
  return {
    ...login,
    outsrc: { slug: p.slug, vendorKey: p.vendorKey, procLocSeq: p.procLocSeq },
  };
};

describe('외주 경로 인식', () => {
  it('등재된 slug 17종을 전부 인식한다', () => {
    expect(OUTSRC_PAGES).toHaveLength(17);
    expect([...OUTSRC_SLUGS]).toEqual(OUTSRC_PAGES.map((p) => p.slug));
    for (const p of OUTSRC_PAGES) {
      expect(outsrcSlugFromPath(`/pop/outsourcing/${p.slug}`)).toBe(p.slug);
      expect(outsrcSlugFromPath(`/pop/outsourcing/${p.slug}/status`)).toBe(p.slug);
    }
  });

  it('🔴 업체 키(vendorKey)만으로는 매치되지 않는다 — 구역 없는 세션 발급 차단', () => {
    // slug 는 17종(업체×구역), vendorKey 는 7종(업체). 정규식을 vendorKey 로 쓰면
    // /pop/outsourcing/sunghyun 이 매치돼 구역이 정해지지 않은 세션이 나간다.
    for (const key of ['sunghyun', 'dawoo', 'garam', 'daekyung', 'dongyeon', 'rebility']) {
      expect(outsrcSlugFromPath(`/pop/outsourcing/${key}`)).toBeNull();
    }
  });

  it('미등재 경로는 null', () => {
    expect(outsrcSlugFromPath('/pop/outsourcing/unknown')).toBeNull();
    expect(outsrcSlugFromPath('/pop/outsourcing/../admin')).toBeNull();
    expect(outsrcSlugFromPath('/pop/work-entry/cp-fab')).toBeNull();
    expect(outsrcSlugFromPath('/pop/outsourcing/sunghyun-jegwanX')).toBeNull();
  });

  it('목록 페이지는 index', () => {
    expect(outsrcSlugFromPath('/pop/outsourcing')).toBe('index');
    expect(outsrcSlugFromPath('/pop/outsourcing/')).toBe('index');
  });
});

describe('외주 세션 발급 판정', () => {
  it('무세션으로 외주 페이지를 열면 그 slug 세션을 발급한다', () => {
    expect(decideAccess('/pop/outsourcing/dongyeon-shot', null)).toEqual({
      action: 'issue-outsrc',
      slug: 'dongyeon-shot',
    });
  });

  it('같은 slug 세션이면 그대로 통과한다', () => {
    expect(
      decideAccess('/pop/outsourcing/dongyeon-shot', outsrc('dongyeon-shot')),
    ).toEqual({ action: 'next' });
  });

  it('🔴 다른 slug 세션으로 오면 재발급한다 — 남의 구역 세션을 물려받지 않는다', () => {
    expect(
      decideAccess('/pop/outsourcing/dongyeon-shot', outsrc('rebility-shot')),
    ).toEqual({ action: 'issue-outsrc', slug: 'dongyeon-shot' });
  });

  it('로그인 세션이면 발급 없이 통과한다', () => {
    expect(decideAccess('/pop/outsourcing/garam-mc', login)).toEqual({
      action: 'next',
    });
  });

  it('목록 페이지는 세션 없이 통과한다 — 단말 최초 설정용', () => {
    expect(decideAccess('/pop/outsourcing', null)).toEqual({ action: 'next' });
  });
});

describe('세션 종류 간 경계', () => {
  it('🔴 외주 세션으로 일반 페이지에 가면 로그인으로 — 비로그인 세션이다', () => {
    expect(decideAccess('/pop/meta/location', outsrc('garam-mc'))).toEqual({
      action: 'redirect',
      to: '/login',
    });
  });

  it('🔴 외주 세션으로 라인 페이지에 가면 라인 단말세션으로 교체된다', () => {
    expect(decideAccess('/pop/work-entry/cp-fab', outsrc('garam-mc'))).toEqual({
      action: 'issue-kiosk',
      line: 'cp-fab',
    });
  });

  it('🔴 kiosk 세션으로 외주 페이지에 가면 외주 세션으로 교체된다', () => {
    expect(decideAccess('/pop/outsourcing/garam-mc', kiosk)).toEqual({
      action: 'issue-outsrc',
      slug: 'garam-mc',
    });
  });

  it('🔴 복수 클레임 세션은 로그인으로 취급되지 않는다 (fail-closed)', () => {
    const both = { ...login, kiosk: 'cp-fab', outsrc: outsrc('garam-mc').outsrc } as SessionPayload;
    expect(decideAccess('/pop/meta/location', both)).toEqual({
      action: 'redirect',
      to: '/login',
    });
    // 외주 페이지에서도 「이미 그 세션」으로 인정하지 않고 재발급한다
    expect(decideAccess('/pop/outsourcing/garam-mc', both)).toEqual({
      action: 'issue-outsrc',
      slug: 'garam-mc',
    });
  });

  it('/login 에서 외주 세션은 로그인으로 보지 않는다', () => {
    expect(decideAccess('/login', outsrc('garam-mc'))).toEqual({ action: 'next' });
    expect(decideAccess('/login', login)).toEqual({ action: 'redirect', to: '/' });
  });
});

describe('외주 세션 페이로드', () => {
  it('구역·업체는 서버 상수에서 온다', () => {
    const p = outsrcPayload('dongyeon-shot');
    expect(p).toMatchObject({
      userSeq: 0,
      userType: 'outsrc',
      outsrc: { slug: 'dongyeon-shot', vendorKey: 'dongyeon', procLocSeq: 103 },
    });
  });

  it('쇼트하도 2사는 같은 구역이되 vendorKey 가 다르다', () => {
    const a = outsrcPayload('dongyeon-shot');
    const b = outsrcPayload('rebility-shot');
    expect(a).toHaveProperty('outsrc.procLocSeq', 103);
    expect(b).toHaveProperty('outsrc.procLocSeq', 103);
    expect((a as { outsrc: { vendorKey: string } }).outsrc.vendorKey).toBe('dongyeon');
    expect((b as { outsrc: { vendorKey: string } }).outsrc.vendorKey).toBe('rebility');
  });

  it('kiosk 클레임을 함께 갖지 않는다 — 클레임은 정확히 1개', () => {
    const p = outsrcPayload('garam-mc');
    expect(p).not.toHaveProperty('kiosk');
  });

  it('프레임 slug 도 세션을 발급하고 family=frame 프로필로 해석된다', () => {
    expect(decideAccess('/pop/outsourcing/daekyung-fr-final', null)).toEqual({
      action: 'issue-outsrc', slug: 'daekyung-fr-final',
    });
    const p = outsrcPayload('daekyung-fr-final');
    expect(p).toMatchObject({ outsrc: { slug: 'daekyung-fr-final', vendorKey: 'daekyung', procLocSeq: 113 } });
    expect(OUTSRC_PAGES.find((x) => x.slug === 'daekyung-fr-final')).toMatchObject({ family: 'frame', plant: '초평' });
  });
});
