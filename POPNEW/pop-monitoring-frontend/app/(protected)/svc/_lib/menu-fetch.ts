import { z } from 'zod';
import { cookies } from 'next/headers';
import { verifySession, SESSION_COOKIE } from '../../../../lib/auth/session';

const schema = z.object({
  data: z.object({
    items: z.array(
      z.object({
        route: z.string(),
        pgmSeq: z.number(),
        secu: z.string(),
      }),
    ),
  }),
});

export interface PermittedMenu {
  routes: Set<string>;
  secu: Map<string, string>;
}

export function parseMenuResponse(raw: unknown): PermittedMenu {
  const p = schema.safeParse(raw);
  if (!p.success) return { routes: new Set(), secu: new Map() };
  return {
    routes: new Set(p.data.data.items.map((i) => i.route)),
    secu: new Map(p.data.data.items.map((i) => [i.route, i.secu])),
  };
}

/**
 * 서버 컴포넌트 전용: 세션 쿠키(pop_sess)에서 userSeq만 뽑아온다 — 3 write 화면
 * (reception/warranty-period/repair-result)의 page.tsx가 감사 귀속(FIX2)용으로 재사용.
 * :3003은 무인증(LAN 신뢰)이라 브라우저가 HttpOnly 쿠키를 못 읽으므로, 세션을 읽을 수 있는
 * 서버 컴포넌트가 값을 얻어 Client에 prop으로 내려준다. 세션 없음/검증 실패 시 0(안전 기본값
 * — write repository가 미지정과 동일하게 처리).
 */
export async function getSessionUserSeq(): Promise<number> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await verifySession(token);
  return session?.userSeq ?? 0;
}

// 서버 컴포넌트 전용: 세션 → /api/svc/menu → 권한 메뉴.
export async function getPermittedMenu(): Promise<PermittedMenu & { userName: string }> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await verifySession(token);
  if (!session) return { routes: new Set(), secu: new Map(), userName: '' };
  // 서버 컴포넌트에서 호출된다 — 상대 URL 이면 fetch 가 던진다.
  // 동일출처 프록시 전환(2026-09-08) 이후 `NEXT_PUBLIC_API_URL` 은 빈 문자열이므로
  // 서버 전용 `BACKEND_ORIGIN` 을 먼저 본다.
  const base = process.env.BACKEND_ORIGIN || process.env.NEXT_PUBLIC_API_URL || '';
  const companySeq = 1; // K-Studio 표준 기본값
  try {
    const r = await fetch(`${base}/api/svc/menu?userSeq=${session.userSeq}&companySeq=${companySeq}`, {
      cache: 'no-store',
    });
    const parsed = parseMenuResponse(await r.json());
    return { ...parsed, userName: session.userName };
  } catch {
    return { routes: new Set(), secu: new Map(), userName: session.userName };
  }
}
