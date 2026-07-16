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
  it('영구정지(LoginStatus=3) → SUSPENDED', async () => {
    const r = await makeService(baseUser({ loginStatus: 3 })).verify('1109001', 'secret');
    expect(r).toMatchObject({ ok: false, reason: 'SUSPENDED' });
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
