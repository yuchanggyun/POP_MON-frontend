import { createHmac, timingSafeEqual } from 'crypto';

/** 일반 로그인 세션 — 모든 세션 종류의 공통 필드 */
export interface PopLoginSession {
  userSeq: number;
  userName: string;
  userType: string | null;
  empSeq: number;
}

/** 라인 전용 페이지 자동 단말세션 — 라인 키(fe|cp-assy|cp-fab|rd|at) */
export interface PopKioskSession extends PopLoginSession {
  kiosk: string;
}

/**
 * CP 붐제관 외주 전용 페이지 세션.
 * slug = 업체×구역 8종(URL 단위) / vendorKey = 업체 6종(귀속 단위) / procLocSeq = 구역 1개.
 * 「업체 1 : 구역 1」이 깨져(성현테크 97·98, 가람테크 100·101) URL 단위와 귀속 단위를 분리했다.
 */
export interface PopOutsrcSession extends PopLoginSession {
  outsrc: { slug: string; vendorKey: string; procLocSeq: number };
}

/**
 * ★ 비로그인 종류는 「명시 유니온」으로 둔다.
 * `Exclude<PopSessionPayload, PopLoginSession>` 로 도출하면 안 된다 — kiosk·outsrc 가
 * PopLoginSession 의 구조적 부분형이라 Exclude 가 셋 다 지워 `never` 가 되고,
 * 그러면 아래 완전성 검사가 **항상 통과하는 무력한 장치**가 된다(가드가 있는 것처럼 보이는데 아무것도 안 잡는다).
 */
export type PopNonLoginSession = PopKioskSession | PopOutsrcSession;
export type PopSessionPayload = PopLoginSession | PopNonLoginSession;

/** 유니온 분배로 비로그인 클레임 키를 도출한다 — 손으로 유지하지 않는다 */
type KeysOf<T> = T extends unknown ? keyof T : never;
type NonLoginClaimKey = Exclude<KeysOf<PopNonLoginSession>, keyof PopLoginSession>;

export const NON_LOGIN_CLAIMS = ['kiosk', 'outsrc'] as const;

// 새 세션 종류를 PopNonLoginSession 에 추가하고 NON_LOGIN_CLAIMS 에 등재하지 않으면 여기서 tsc 에러.
type _MissingClaim = Exclude<NonLoginClaimKey, (typeof NON_LOGIN_CLAIMS)[number]>;
const _assertClaimsComplete: [_MissingClaim] extends [never] ? true : never = true;
void _assertClaimsComplete;

export type PopSessionKind = 'login' | (typeof NON_LOGIN_CLAIMS)[number];

/** 클레임 복수 보유 = 위조·버그. 조용히 한쪽으로 판정하지 않고 거부한다. */
export class InvalidPopSessionError extends Error {}

/** 클레임 열람용 뷰 — 도출 키 집합에 묶여 있어 새 종류가 생기면 뷰도 함께 넓어진다 */
type ClaimView = Partial<Record<NonLoginClaimKey, unknown>>;

/**
 * 세션 종류를 판정한다. 클레임이 정확히 1개여야 하며, 2개 이상이면 던진다 —
 * 조용히 첫 항목으로 판정하면 kiosk 허용 경로가 외주에 열린다.
 */
export function popSessionKind(session: PopSessionPayload): PopSessionKind {
  const view = session as ClaimView;
  const found = NON_LOGIN_CLAIMS.filter((c) => view[c] !== undefined);
  if (found.length > 1) {
    throw new InvalidPopSessionError(`복수 클레임 세션: ${found.join(',')}`);
  }
  return found[0] ?? 'login';
}

/** 실제 로그인 세션인가 — 복수 클레임은 fail-closed 로 false */
export function isRealPopLogin(
  session: PopSessionPayload | null,
): session is PopLoginSession {
  if (!session) return false;
  try {
    return popSessionKind(session) === 'login';
  } catch {
    return false;
  }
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
