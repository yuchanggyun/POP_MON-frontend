import { NextRequest, NextResponse } from 'next/server';
import { verifySession, signSession, SESSION_COOKIE } from './lib/auth/session';
import { resolveGate } from './lib/svc/next-path';
import { decideAccess, kioskPayload } from './lib/auth/access';

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const session = await verifySession(token);
  const real = session && !session.kiosk ? session : null;

  if (pathname.startsWith('/svc')) {
    const gate = resolveGate(pathname, !!real);
    if ('redirect' in gate) return NextResponse.redirect(new URL(gate.redirect, req.url));
    return NextResponse.next();
  }

  // 판정 규칙은 lib/auth/access.ts(순수 함수, 테스트 대상). 라인 전용 페이지는 단말세션을 자동 발급한다.
  const d = decideAccess(pathname, session);
  if (d.action === 'next') return NextResponse.next();
  if (d.action === 'issue-kiosk') {
    const res = NextResponse.next();
    res.cookies.set(SESSION_COOKIE, await signSession(kioskPayload(d.line)), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      // 세션 쿠키(브라우저 종료 시 만료). 라인 페이지를 다시 열면 재발급된다.
    });
    return res;
  }
  if (d.to === '/') return NextResponse.redirect(new URL('/', req.url));
  const url = new URL('/login', req.url);
  url.searchParams.set('next', pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  // _next 정적/이미지, favicon, /api/auth/* 는 게이팅 제외. 나머지 전부(=/, /monit/*, /pop/* ...) 게이팅.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api/auth).*)'],
};
