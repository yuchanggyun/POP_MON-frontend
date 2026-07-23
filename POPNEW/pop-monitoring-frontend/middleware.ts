import { NextRequest, NextResponse } from 'next/server';
import { verifySession, SESSION_COOKIE } from './lib/auth/session';
import { resolveGate } from './lib/svc/next-path';

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const session = await verifySession(token);

  // 로그인 페이지: 이미 로그인 상태면 홈으로
  if (pathname === '/login') {
    if (session) return NextResponse.redirect(new URL('/', req.url));
    return NextResponse.next();
  }

  if (pathname.startsWith('/svc')) {
    const gate = resolveGate(pathname, !!session);
    if ('redirect' in gate) return NextResponse.redirect(new URL(gate.redirect, req.url));
    return NextResponse.next();
  }

  // 그 외 매칭 경로: 세션 없으면 로그인으로
  if (!session) {
    const url = new URL('/login', req.url);
    url.searchParams.set('next', pathname + search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // _next 정적/이미지, favicon, /api/auth/* 는 게이팅 제외. 나머지 전부(=/, /monit/*, /pop/* ...) 게이팅.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api/auth).*)'],
};
