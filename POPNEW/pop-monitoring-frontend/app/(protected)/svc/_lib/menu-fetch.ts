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

// 서버 컴포넌트 전용: 세션 → /api/svc/menu → 권한 메뉴.
export async function getPermittedMenu(): Promise<PermittedMenu & { userName: string }> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await verifySession(token);
  if (!session) return { routes: new Set(), secu: new Map(), userName: '' };
  const base = process.env.NEXT_PUBLIC_API_URL ?? '';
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
