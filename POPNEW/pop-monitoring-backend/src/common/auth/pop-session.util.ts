import { createHmac, timingSafeEqual } from 'crypto';

export interface PopSessionPayload {
  userSeq: number;
  userName: string;
  userType: string | null;
  empSeq: number;
  /** 라인 전용 페이지 자동 단말세션 — 라인 키(fe|cp-assy|cp-fab|rd|at). 일반 로그인에는 없다. */
  kiosk?: string;
}

// Next pop-monitoring-frontend/lib/auth/session.ts 의 백엔드 미러(바이트 호환 검증).
// 토큰: `body.sig`, body=base64url(utf8(JSON(payload))), sig=base64url(HMAC-SHA256(body, secret)).
export function verifyPopSession(
  token: string | undefined | null,
): PopSessionPayload | null {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [body, sig] = parts;
  const secret = process.env.POPNEW_SESSION_SECRET;
  if (!secret) throw new Error('POPNEW_SESSION_SECRET 미설정');
  const expected = createHmac('sha256', secret).update(body).digest();
  let provided: Buffer;
  try {
    provided = Buffer.from(sig, 'base64url');
  } catch {
    return null;
  }
  if (provided.length !== expected.length) return null;
  if (!timingSafeEqual(provided, expected)) return null;
  try {
    return JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8'),
    ) as PopSessionPayload;
  } catch {
    return null;
  }
}
