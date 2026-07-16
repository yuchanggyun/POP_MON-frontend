import { NextRequest, NextResponse } from 'next/server';
import { signSession, SESSION_COOKIE, type SessionPayload } from '../../../../lib/auth/session';
import { loginLimiter, sameOriginFromHeaders } from '../../../../lib/auth/guard';

const MSG: Record<string, string> = {
  NO_USER: '등록되지 않은 사용자입니다.',
  BAD_PASSWORD: '비밀번호가 틀립니다. 새로 입력하세요!',
  SUSPENDED: '영구정지된 사용자입니다.',
  EXPIRED: '사용기한이 만료되었습니다.',
  BAD_INPUT: 'ID/비밀번호를 입력하세요.',
};

export async function POST(req: NextRequest) {
  const origin = req.headers.get('origin');
  const host = req.headers.get('host');
  if (!sameOriginFromHeaders(origin, host)) {
    return NextResponse.json({ error: 'origin' }, { status: 403 });
  }

  let body: { userId?: string; password?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'bad body' }, { status: 400 }); }
  const userId = (body.userId ?? '').trim();
  const password = body.password ?? '';
  if (!userId || !password) return NextResponse.json({ error: MSG.BAD_INPUT }, { status: 400 });

  const ip = (req.headers.get('x-forwarded-for') || 'x').split(',')[0].trim();
  const rl = loginLimiter(`${ip}:${userId}`);
  if (!rl.ok) return NextResponse.json({ error: `잠시 후 다시 시도(${rl.retryAfter}s)` }, { status: 429 });

  const base = process.env.NEXT_PUBLIC_API_URL;
  if (!base) return NextResponse.json({ error: '서버 설정 오류' }, { status: 500 });

  let verify: { ok: boolean; reason: string; user: SessionPayload | null };
  try {
    const r = await fetch(`${base}/api/auth/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, password }),
    });
    const json = await r.json();
    verify = json?.data; // 전역 인터셉터 래핑 해제
  } catch {
    return NextResponse.json({ error: '인증 서버 연결 실패' }, { status: 502 });
  }

  if (!verify || !verify.ok || !verify.user) {
    return NextResponse.json({ error: MSG[verify?.reason] || '로그인 실패' }, { status: 401 });
  }

  const token = await signSession(verify.user);
  const res = NextResponse.json({ user: verify.user });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    // Max-Age/expires 미설정 → 세션 쿠키(브라우저 종료 시 만료)
  });
  return res;
}
