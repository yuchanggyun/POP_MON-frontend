// lib/auth/access.ts — middleware 접근 판정(순수 함수, 테스트 대상)
// 라인 전용 페이지(/pop/work-entry/{fe,cp-assy,cp-fab,rd,at}, /pop/work-entry/lines)는 로그인 없이 연다.
// 서버가 라인별 "단말세션"(kiosk) 쿠키를 자동 발급하고, 그 세션은 라인 페이지 밖에서는 무효다.
// 스펙: docs/superpowers/specs/2026-09-05-pop-work-entry-line-pages-design.md (§8 무세션 단말)
import type { SessionPayload } from './session';

export const KIOSK_LINE_KEYS = ['fe', 'cp-assy', 'cp-fab', 'rd', 'at'] as const;
export type KioskLineKey = (typeof KIOSK_LINE_KEYS)[number];

const LINE_PATH_RE = /^\/pop\/work-entry\/(fe|cp-assy|cp-fab|rd|at)(?:\/|$)/;
const LINES_INDEX_PATH = '/pop/work-entry/lines';

/** 라인 전용 페이지 경로면 라인 키, 목록 페이지면 'lines', 아니면 null */
export function kioskLineFromPath(pathname: string): KioskLineKey | 'lines' | null {
  if (pathname === LINES_INDEX_PATH || pathname === LINES_INDEX_PATH + '/') return 'lines';
  const m = LINE_PATH_RE.exec(pathname);
  return m ? (m[1] as KioskLineKey) : null;
}

export function kioskPayload(line: KioskLineKey): SessionPayload {
  return { userSeq: 0, userName: `POP 단말 · ${line}`, userType: 'kiosk', empSeq: 0, kiosk: line };
}

export type AccessDecision =
  | { action: 'next' }
  | { action: 'redirect'; to: '/login' | '/' }
  | { action: 'issue-kiosk'; line: KioskLineKey };

/**
 * 판정 규칙
 * - /login: 일반 세션이면 홈으로, 아니면 통과(단말세션은 로그인 안 된 것으로 본다)
 * - 라인 페이지: 일반 세션이면 통과. 아니면 그 라인의 단말세션을 (재)발급하고 통과
 * - 라인 목록 페이지: 항상 통과
 * - 그 외: 일반 세션만 통과. 단말세션·무세션은 로그인으로
 */
export function decideAccess(pathname: string, session: SessionPayload | null): AccessDecision {
  const real = session && !session.kiosk ? session : null;
  if (pathname === '/login') return real ? { action: 'redirect', to: '/' } : { action: 'next' };
  const line = kioskLineFromPath(pathname);
  if (line === 'lines') return { action: 'next' };
  if (line) {
    if (real) return { action: 'next' };
    if (session?.kiosk === line) return { action: 'next' };
    return { action: 'issue-kiosk', line };
  }
  return real ? { action: 'next' } : { action: 'redirect', to: '/login' };
}
