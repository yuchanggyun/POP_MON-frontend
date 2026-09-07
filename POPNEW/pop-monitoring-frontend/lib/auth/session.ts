export const SESSION_COOKIE = 'pop_sess';

/** 일반 로그인 세션 — 모든 세션 종류의 공통 필드 */
export interface LoginSession {
  userSeq: number;
  userName: string;
  userType: string | null;
  empSeq: number;
}

/** 라인 전용 페이지 자동 단말세션 — 라인 키(fe|cp-assy|cp-fab|rd|at) */
export interface KioskSession extends LoginSession {
  kiosk: string;
}

/**
 * CP 붐제관 외주 전용 페이지 세션.
 * slug=업체×구역 8종(URL) / vendorKey=업체 6종(귀속) / procLocSeq=구역 1개.
 */
export interface OutsrcSession extends LoginSession {
  outsrc: { slug: string; vendorKey: string; procLocSeq: number };
}

/**
 * ★ 비로그인 종류는 「명시 유니온」으로 둔다.
 * `Exclude<SessionPayload, LoginSession>` 로 도출하면 kiosk·outsrc 가 LoginSession 의
 * 구조적 부분형이라 셋 다 지워져 `never` 가 되고, 아래 완전성 검사가
 * **항상 통과하는 무력한 장치**가 된다(가드가 있는 것처럼 보이는데 아무것도 안 잡는다).
 */
export type NonLoginSession = KioskSession | OutsrcSession;
export type SessionPayload = LoginSession | NonLoginSession;

type KeysOf<T> = T extends unknown ? keyof T : never;
type NonLoginClaimKey = Exclude<KeysOf<NonLoginSession>, keyof LoginSession>;

export const NON_LOGIN_CLAIMS = ['kiosk', 'outsrc'] as const;

// 새 세션 종류를 NonLoginSession 에 추가하고 여기 등재하지 않으면 tsc 에러가 난다.
type _MissingClaim = Exclude<NonLoginClaimKey, (typeof NON_LOGIN_CLAIMS)[number]>;
const _assertClaimsComplete: [_MissingClaim] extends [never] ? true : never = true;
void _assertClaimsComplete;

export type SessionKind = 'login' | (typeof NON_LOGIN_CLAIMS)[number];

/** 클레임 복수 보유 = 위조·버그. 조용히 한쪽으로 판정하지 않고 거부한다. */
export class InvalidSessionError extends Error {}

type ClaimView = Partial<Record<NonLoginClaimKey, unknown>>;

export function sessionKind(session: SessionPayload): SessionKind {
  const view = session as ClaimView;
  const found = NON_LOGIN_CLAIMS.filter((c) => view[c] !== undefined);
  if (found.length > 1) {
    throw new InvalidSessionError(`복수 클레임 세션: ${found.join(',')}`);
  }
  return found[0] ?? 'login';
}

/** 실제 로그인 세션인가 — 복수 클레임은 fail-closed 로 false */
export function isRealLogin(
  session: SessionPayload | null,
): session is LoginSession {
  if (!session) return false;
  try {
    return sessionKind(session) === 'login';
  } catch {
    return false;
  }
}

const enc = new TextEncoder();
const dec = new TextDecoder();

function bytesToB64url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmacKey(): Promise<CryptoKey> {
  const secret = process.env.POPNEW_SESSION_SECRET;
  if (!secret) throw new Error('POPNEW_SESSION_SECRET 미설정');
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function signSession(payload: SessionPayload): Promise<string> {
  const body = bytesToB64url(enc.encode(JSON.stringify(payload)));
  const sigBuf = await crypto.subtle.sign('HMAC', await hmacKey(), enc.encode(body));
  return `${body}.${bytesToB64url(new Uint8Array(sigBuf))}`;
}

export async function verifySession(token: string | undefined | null): Promise<SessionPayload | null> {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [body, sig] = parts;
  const key = await hmacKey(); // throws if POPNEW_SESSION_SECRET unset — must propagate, NOT become null
  let ok = false;
  try {
    ok = await crypto.subtle.verify('HMAC', key, b64urlToBytes(sig), enc.encode(body));
  } catch {
    return null;
  }
  if (!ok) return null;
  try {
    return JSON.parse(dec.decode(b64urlToBytes(body))) as SessionPayload;
  } catch {
    return null;
  }
}
