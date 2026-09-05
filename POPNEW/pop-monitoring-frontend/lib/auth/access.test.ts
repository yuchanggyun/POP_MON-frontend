import { describe, it, expect } from 'vitest';
import { decideAccess, kioskLineFromPath, kioskPayload } from './access';

const real = { userSeq: 603, userName: 'T', userType: null, empSeq: 1 };
const kioskFe = kioskPayload('fe');

describe('kioskLineFromPath', () => {
  it('라인 5경로 → 키', () => {
    for (const k of ['fe', 'cp-assy', 'cp-fab', 'rd', 'at']) {
      expect(kioskLineFromPath(`/pop/work-entry/${k}`)).toBe(k);
      expect(kioskLineFromPath(`/pop/work-entry/${k}/`)).toBe(k);
    }
  });
  it('목록 페이지 → lines, 통합 페이지·유사 경로 → null', () => {
    expect(kioskLineFromPath('/pop/work-entry/lines')).toBe('lines');
    expect(kioskLineFromPath('/pop/work-entry')).toBeNull();
    expect(kioskLineFromPath('/pop/work-entry/fe2')).toBeNull();
    expect(kioskLineFromPath('/pop/order-entry')).toBeNull();
    expect(kioskLineFromPath('/pop/virt-plan-link')).toBeNull();
  });
});

describe('decideAccess', () => {
  it('라인 페이지: 무세션 → 단말세션 발급', () => {
    expect(decideAccess('/pop/work-entry/cp-fab', null)).toEqual({ action: 'issue-kiosk', line: 'cp-fab' });
  });
  it('라인 페이지: 같은 라인 단말세션 → 통과, 다른 라인 단말세션 → 재발급', () => {
    expect(decideAccess('/pop/work-entry/fe', kioskFe)).toEqual({ action: 'next' });
    expect(decideAccess('/pop/work-entry/at', kioskFe)).toEqual({ action: 'issue-kiosk', line: 'at' });
  });
  it('라인 페이지: 일반 세션 → 통과(발급 없음)', () => {
    expect(decideAccess('/pop/work-entry/rd', real)).toEqual({ action: 'next' });
  });
  it('라인 목록 페이지는 항상 통과', () => {
    expect(decideAccess('/pop/work-entry/lines', null)).toEqual({ action: 'next' });
  });
  it('그 외 경로: 단말세션은 무세션 취급 → 로그인', () => {
    expect(decideAccess('/pop/work-entry', kioskFe)).toEqual({ action: 'redirect', to: '/login' });
    expect(decideAccess('/pop/virt-plan-link', kioskFe)).toEqual({ action: 'redirect', to: '/login' });
    expect(decideAccess('/', null)).toEqual({ action: 'redirect', to: '/login' });
    expect(decideAccess('/monit/fe', real)).toEqual({ action: 'next' });
  });
  it('/login: 일반 세션 → 홈, 단말세션·무세션 → 통과', () => {
    expect(decideAccess('/login', real)).toEqual({ action: 'redirect', to: '/' });
    expect(decideAccess('/login', kioskFe)).toEqual({ action: 'next' });
    expect(decideAccess('/login', null)).toEqual({ action: 'next' });
  });
  it('kioskPayload: userSeq 0·userType kiosk·kiosk=라인', () => {
    expect(kioskPayload('at')).toEqual({ userSeq: 0, userName: 'POP 단말 · at', userType: 'kiosk', empSeq: 0, kiosk: 'at' });
  });
});
