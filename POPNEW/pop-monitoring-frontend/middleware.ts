import { NextRequest, NextResponse } from 'next/server';
import {
  verifySession,
  signSession,
  isRealLogin,
  SESSION_COOKIE,
} from './lib/auth/session';
import { resolveGate } from './lib/svc/next-path';
import { decideAccess, kioskPayload, outsrcPayload } from './lib/auth/access';

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const session = await verifySession(token);
  // 판정식을 여기 다시 적지 않는다 — access.ts 의 isRealLogin 이 유일한 정본이다.
  // 부정 목록(`!session.kiosk`)으로 두면 새 세션 종류가 생겼을 때 조용히 통과한다.
  const real = isRealLogin(session) ? session : null;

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
  if (d.action === 'issue-outsrc') {
    const payload = outsrcPayload(d.slug);
    // 미등재 slug 는 발급하지 않는다 — 정규식이 이미 막지만 이중으로 fail-closed.
    if (!payload) {
      const url = new URL('/login', req.url);
      url.searchParams.set('next', pathname + search);
      return NextResponse.redirect(url);
    }
    const res = NextResponse.next();
    res.cookies.set(SESSION_COOKIE, await signSession(payload), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
    });
    return res;
  }
  if (d.to === '/') return NextResponse.redirect(new URL('/', req.url));
  const url = new URL('/login', req.url);
  url.searchParams.set('next', pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  // _next 정적/이미지, favicon, **/api/* 전체**는 게이팅 제외. 나머지(=/, /monit/*, /pop/* ...) 게이팅.
  //
  // ★ `api/auth` → `api/` 로 확대 (2026-09-08). next.config.ts 의 rewrite 로 `/api/*` 가
  //   백엔드 프록시 경로가 됐다. 그대로 두면 미들웨어가 API 호출까지 판정해서,
  //   `decideAccess` 가 `/api/outsrc/...` 를 페이지 경로로 못 알아보고 **전부 `/login` 으로 307** 시킨다
  //   (외주·단말 세션은 `isRealLogin` 이 false 라 무로그인 화면이 통째로 죽는다).
  //   API 인증은 백엔드 `PopSessionGuard` 가 담당한다 — 미들웨어의 역할은 페이지 게이팅이다.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api/).*)'],
};
