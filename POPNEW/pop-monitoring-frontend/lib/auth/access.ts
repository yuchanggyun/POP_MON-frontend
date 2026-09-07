// lib/auth/access.ts — middleware 접근 판정(순수 함수, 테스트 대상)
// 라인 전용 페이지(/pop/work-entry/{fe,cp-assy,cp-fab,rd,at}, /pop/work-entry/lines)는 로그인 없이 연다.
// CP 붐제관 외주 페이지(/pop/outsourcing/<slug>)도 로그인 없이 열되 **다른 세션 종류**를 발급한다.
// 서버가 자동 발급한 세션은 그 페이지 밖에서는 무효다.
// 스펙: docs/superpowers/specs/2026-09-05-pop-work-entry-line-pages-design.md (§8 무세션 단말)
//       docs/superpowers/specs/2026-09-06-cp-fab-outsourcing-pages-design.md (§4.1)
import type { SessionPayload, SessionKind } from './session';
import { isRealLogin, sessionKind } from './session';
import { OUTSRC_SLUGS, outsrcPage } from './outsrcProfiles';
import type { OutsrcSlug } from './outsrcProfiles';

export const KIOSK_LINE_KEYS = ['fe', 'cp-assy', 'cp-fab', 'rd', 'at'] as const;
export type KioskLineKey = (typeof KIOSK_LINE_KEYS)[number];

const LINE_PATH_RE = /^\/pop\/work-entry\/(fe|cp-assy|cp-fab|rd|at)(?:\/|$)/;
const LINES_INDEX_PATH = '/pop/work-entry/lines';

/**
 * 외주 경로 정규식 — **slug 8종을 전부 나열한다.**
 * ⚠ 업체 6종(`vendorKey`)으로 쓰면 `/pop/outsourcing/sunghyun` 이 매치돼
 *   구역이 없는 세션이 발급된다. URL 단위는 slug 다.
 */
const OUTSRC_PATH_RE = new RegExp(
  `^/pop/outsourcing/(${OUTSRC_SLUGS.join('|')})(?:/|$)`,
);
const OUTSRC_INDEX_PATH = '/pop/outsourcing';

/** 라인 전용 페이지 경로면 라인 키, 목록 페이지면 'lines', 아니면 null */
export function kioskLineFromPath(pathname: string): KioskLineKey | 'lines' | null {
  if (pathname === LINES_INDEX_PATH || pathname === LINES_INDEX_PATH + '/') return 'lines';
  const m = LINE_PATH_RE.exec(pathname);
  return m ? (m[1] as KioskLineKey) : null;
}

/** 외주 전용 페이지 경로면 slug, 목록 페이지면 'index', 아니면 null */
export function outsrcSlugFromPath(pathname: string): OutsrcSlug | 'index' | null {
  if (pathname === OUTSRC_INDEX_PATH || pathname === OUTSRC_INDEX_PATH + '/') return 'index';
  const m = OUTSRC_PATH_RE.exec(pathname);
  return m ? (m[1] as OutsrcSlug) : null;
}

export function kioskPayload(line: KioskLineKey): SessionPayload {
  return { userSeq: 0, userName: `POP 단말 · ${line}`, userType: 'kiosk', empSeq: 0, kiosk: line };
}

/**
 * 외주 세션 페이로드 — 구역·업체는 **서버 상수에서** 온다(요청이 주장할 수 없다).
 * 미등재 slug 면 null 이며, 호출측은 발급하지 않고 로그인으로 보낸다.
 */
export function outsrcPayload(slug: OutsrcSlug): SessionPayload | null {
  const p = outsrcPage(slug);
  if (!p) return null;
  return {
    userSeq: 0,
    userName: `외주 단말 · ${p.vendorName} ${p.procName}`,
    userType: 'outsrc',
    empSeq: 0,
    outsrc: { slug: p.slug, vendorKey: p.vendorKey, procLocSeq: p.procLocSeq },
  };
}

/**
 * 세션 종류를 판정하되, **복수 클레임은 null** 로 떨어뜨린다.
 *
 * 복수 클레임(kiosk+outsrc 동시 보유)은 위조·버그 신호다. 그대로 통과시키면
 * 화면은 열리는데 백엔드가 전부 401 을 돌려주어 현장이 원인을 알 수 없다.
 * null 이면 아래 판정이 세션을 **재발급**하므로 정상 상태로 복구된다.
 */
function claimKind(session: SessionPayload | null): SessionKind | null {
  if (!session) return null;
  try {
    return sessionKind(session);
  } catch {
    return null;
  }
}

export type AccessDecision =
  | { action: 'next' }
  | { action: 'redirect'; to: '/login' | '/' }
  | { action: 'issue-kiosk'; line: KioskLineKey }
  | { action: 'issue-outsrc'; slug: OutsrcSlug };

/**
 * 판정 규칙
 * - /login: 일반 세션이면 홈으로, 아니면 통과(비로그인 세션은 로그인 안 된 것으로 본다)
 * - 라인 페이지: 일반 세션이면 통과. 아니면 그 라인의 단말세션을 (재)발급하고 통과
 * - 외주 페이지: 일반 세션이면 통과. 그 slug 의 외주 세션이면 통과. 아니면 (재)발급
 * - 두 목록 페이지: 항상 통과
 * - 그 외: 일반 세션만 통과. 비로그인 세션·무세션은 로그인으로
 *
 * ★ `isRealLogin` 이 판정의 유일한 축이다 — 여기에 `!session.kiosk` 같은 부정 목록을
 *   다시 적으면 새 세션 종류가 생겼을 때 조용히 통과한다.
 */
export function decideAccess(pathname: string, session: SessionPayload | null): AccessDecision {
  const real = isRealLogin(session) ? session : null;
  const kind = claimKind(session);
  if (pathname === '/login') return real ? { action: 'redirect', to: '/' } : { action: 'next' };

  const line = kioskLineFromPath(pathname);
  if (line === 'lines') return { action: 'next' };
  if (line) {
    if (real) return { action: 'next' };
    if (kind === 'kiosk' && (session as { kiosk: string }).kiosk === line) {
      return { action: 'next' };
    }
    return { action: 'issue-kiosk', line };
  }

  const slug = outsrcSlugFromPath(pathname);
  if (slug === 'index') return { action: 'next' };
  if (slug) {
    if (real) return { action: 'next' };
    if (
      kind === 'outsrc' &&
      (session as { outsrc: { slug: string } }).outsrc.slug === slug
    ) {
      return { action: 'next' };
    }
    return { action: 'issue-outsrc', slug };
  }

  return real ? { action: 'next' } : { action: 'redirect', to: '/login' };
}
