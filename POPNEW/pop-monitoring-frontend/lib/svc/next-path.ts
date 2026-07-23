export type Gate = { redirect: string } | { next: true };

// 서비스 섹션 게이팅 판정. 기존 /login·(protected) 게이팅은 미들웨어 본체가 담당.
export function resolveGate(pathname: string, hasSession: boolean): Gate {
  if (pathname === '/svc/login') {
    return hasSession ? { redirect: '/svc' } : { next: true };
  }
  if (pathname === '/svc' || pathname.startsWith('/svc/')) {
    if (!hasSession) return { redirect: `/svc/login?next=${encodeURIComponent(pathname)}` };
    return { next: true };
  }
  return { next: true };
}
