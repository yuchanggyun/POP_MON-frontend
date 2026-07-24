import { UnauthorizedException } from '@nestjs/common';
import { createHmac } from 'crypto';
import { PopSessionGuard } from './pop-session.guard';

const SECRET = 'test-secret-123';
function signCookie(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', SECRET).update(body).digest('base64url');
  return `pop_sess=${body}.${sig}`;
}
function ctx(cookie?: string): any {
  const req: any = { headers: cookie ? { cookie } : {} };
  return { switchToHttp: () => ({ getRequest: () => req }), __req: req };
}

describe('PopSessionGuard', () => {
  const OLD = process.env.POPNEW_SESSION_SECRET;
  beforeAll(() => {
    process.env.POPNEW_SESSION_SECRET = SECRET;
  });
  afterAll(() => {
    process.env.POPNEW_SESSION_SECRET = OLD;
  });
  const guard = new PopSessionGuard();

  it('유효 쿠키 → true + req.popSession 부착', () => {
    const c = ctx(
      signCookie({ userSeq: 603, userName: 'T10', userType: null, empSeq: 0 }),
    );
    expect(guard.canActivate(c)).toBe(true);
    expect(c.__req.popSession.userSeq).toBe(603);
  });
  it('쿠키 없음 → UnauthorizedException', () => {
    expect(() => guard.canActivate(ctx())).toThrow(UnauthorizedException);
  });
  it('다른 쿠키만 있음 → UnauthorizedException', () => {
    expect(() => guard.canActivate(ctx('foo=bar; baz=qux'))).toThrow(
      UnauthorizedException,
    );
  });
  it('변조 토큰 → UnauthorizedException', () => {
    const c =
      signCookie({ userSeq: 1, userName: 'x', userType: null, empSeq: 0 }).slice(
        0,
        -2,
      ) + 'ZZ';
    expect(() => guard.canActivate(ctx(c))).toThrow(UnauthorizedException);
  });
});
