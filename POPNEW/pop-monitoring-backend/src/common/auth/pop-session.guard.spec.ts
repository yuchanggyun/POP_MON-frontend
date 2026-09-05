import { UnauthorizedException } from '@nestjs/common';
import { createHmac } from 'crypto';
import { PopSessionGuard } from './pop-session.guard';
import { POP_ALLOW_KIOSK } from './allow-kiosk.decorator';

const SECRET = 'test-secret-123';
function signCookie(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', SECRET).update(body).digest('base64url');
  return `pop_sess=${body}.${sig}`;
}
function ctx(cookie?: string, allowKiosk = false): any {
  const req: any = { headers: cookie ? { cookie } : {} };
  // @AllowKiosk() 가 붙은 핸들러를 흉내: Reflector 가 읽는 메타데이터를 함수에 직접 심는다
  const handler = function h() {};
  if (allowKiosk) Reflect.defineMetadata(POP_ALLOW_KIOSK, true, handler);
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => handler,
    getClass: () => class C {},
    __req: req,
  };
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
  it('단말세션(kiosk): @AllowKiosk 없는 핸들러 → UnauthorizedException', () => {
    const c = ctx(
      signCookie({ userSeq: 0, userName: 'POP 단말 · fe', userType: 'kiosk', empSeq: 0, kiosk: 'fe' }),
    );
    expect(() => guard.canActivate(c)).toThrow(UnauthorizedException);
  });
  it('단말세션(kiosk): @AllowKiosk 핸들러 → true + req.popSession.kiosk', () => {
    const c = ctx(
      signCookie({ userSeq: 0, userName: 'POP 단말 · fe', userType: 'kiosk', empSeq: 0, kiosk: 'fe' }),
      true,
    );
    expect(guard.canActivate(c)).toBe(true);
    expect(c.__req.popSession.kiosk).toBe('fe');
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
