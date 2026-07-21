// SCM 협력사 강제 스코핑 — 단일 지점.
// 스펙 §4: 협력사 세션(custSeq≠0)은 모든 SCM 조회에서 자기 거래처만.
// SP 계약(docs/scm-web/probes/pilot_contracts.md §2): CustSeq=0 → 전체, ≠0 → 해당 거래처.
// 이 모듈을 우회해 API가 직접 CustSeq를 봉투에 넣는 것은 Global Constraints 위반.
import { verifySession, SESSION_COOKIE } from '../erp/session.mjs';

export function resolveCustScope(session, requestedCustSeq) {
  const raw = session?.custSeq;
  if (raw === undefined || raw === null) throw new Error('세션에 custSeq 없음 — 파손 세션');
  const sess = Number(raw);
  if (!Number.isInteger(sess) || sess < 0) throw new Error('세션 custSeq 비정상');
  if (sess !== 0) return { custSeq: sess, forced: true };
  const req = Number(requestedCustSeq);
  return { custSeq: Number.isInteger(req) && req > 0 ? req : 0, forced: false };
}

function readCookie(req, name) {
  const raw = req.headers?.cookie || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}

/** erp_sess 검증 — 실패 시 null (호출측이 401 응답) */
export function requireScmSession(req) {
  return verifySession(readCookie(req, SESSION_COOKIE));
}
