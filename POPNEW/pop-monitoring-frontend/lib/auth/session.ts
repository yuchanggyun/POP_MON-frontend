export const SESSION_COOKIE = 'pop_sess';

export interface SessionPayload {
  userSeq: number;
  userName: string;
  userType: string | null;
  empSeq: number;
  /** 라인 전용 페이지 자동 단말세션 — 라인 키(fe|cp-assy|cp-fab|rd|at). 일반 로그인 세션에는 없다. */
  kiosk?: string;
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
