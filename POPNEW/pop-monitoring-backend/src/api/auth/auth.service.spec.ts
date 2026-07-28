import { AuthService } from './auth.service';
import type { AuthRepository, AuthUserRow } from './auth.repository';
import { hashPassword } from '../../common/utils/pwd-hash.util';

const baseUser = (over: Partial<AuthUserRow> = {}): AuthUserRow => ({
  userSeq: 603, empSeq: 10, companySeq: 1, userId: '1109001', userName: '유창균',
  userType: '0', loginStatus: 0, userlimitDate: '', loginPwd: hashPassword('secret'), ...over,
});

const makeService = (row: AuthUserRow | null): AuthService => {
  const repo = { findUser: jest.fn().mockResolvedValue(row) } as unknown as AuthRepository;
  return new AuthService(repo);
};

describe('AuthService.verify', () => {
  it('정답 비번 → ok, user(해시 제거)', async () => {
    const r = await makeService(baseUser()).verify('1109001', 'secret');
    expect(r.ok).toBe(true);
    expect(r.user).toEqual({ userSeq: 603, userName: '유창균', userType: '0', empSeq: 10 });
  });
  it('오답 비번 → BAD_PASSWORD, user null', async () => {
    const r = await makeService(baseUser()).verify('1109001', 'wrong');
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('BAD_PASSWORD');
    expect(r.user).toBeNull();
  });
  it('미존재 → NO_USER', async () => {
    const r = await makeService(null).verify('nobody', 'x');
    expect(r).toMatchObject({ ok: false, reason: 'NO_USER', user: null });
  });
  it('영구정지(LoginStatus=3, 레거시 값) → SUSPENDED', async () => {
    const r = await makeService(baseUser({ loginStatus: 3 })).verify('1109001', 'secret');
    expect(r).toMatchObject({ ok: false, reason: 'SUSPENDED' });
  });
  // R-01: 운영 _TCAUser의 실제 '영구중지' 코드는 18004(실측 817건). 3만 검사하던 구현은 아무도 못 막았다.
  it('영구정지(LoginStatus=18004, 운영 실코드) → SUSPENDED', async () => {
    const r = await makeService(baseUser({ loginStatus: 18004 })).verify('1109001', 'secret');
    expect(r).toMatchObject({ ok: false, reason: 'SUSPENDED' });
  });
  it('정상 코드(0/18001/18002/18003)는 정지가 아니다', async () => {
    for (const s of [0, 18001, 18002, 18003]) {
      const r = await makeService(baseUser({ loginStatus: s })).verify('1109001', 'secret');
      expect(r.ok).toBe(true);
    }
  });
  it('사용기한 만료 → EXPIRED', async () => {
    const r = await makeService(baseUser({ userlimitDate: '20000101' })).verify('1109001', 'secret');
    expect(r).toMatchObject({ ok: false, reason: 'EXPIRED' });
  });
  it('빈 입력 → BAD_INPUT', async () => {
    const r = await makeService(baseUser()).verify('', 'secret');
    expect(r).toMatchObject({ ok: false, reason: 'BAD_INPUT', user: null });
    const r2 = await makeService(baseUser()).verify('1109001', '');
    expect(r2).toMatchObject({ ok: false, reason: 'BAD_INPUT', user: null });
  });
  it("userlimitDate '00000000'(무제한 센티널) → 만료 아님(정답 비번이면 OK)", async () => {
    const r = await makeService(baseUser({ userlimitDate: '00000000' })).verify('1109001', 'secret');
    expect(r.ok).toBe(true);
  });
});
