// SCM 협력사 강제 스코핑 — 단일 지점.
// 스펙 §4: 협력사 세션(custSeq≠0)은 모든 SCM 조회에서 자기 거래처만.
// SP 계약(docs/scm-web/probes/pilot_contracts.md §2): CustSeq=0 → 전체, ≠0 → 해당 거래처.
// 이 모듈을 우회해 API가 직접 CustSeq를 봉투에 넣는 것은 Global Constraints 위반.
import { verifySession, SESSION_COOKIE } from '../erp/session.mjs';

export function resolveCustScope(session, requestedCustSeq) {
  const raw = session?.custSeq;
  if (raw === undefined || raw === null) throw new Error('세션에 custSeq 없음 — 파손 세션');
  const sess = Number(raw);
  // ★음수 = 협력사인데 유효 계약이 없음(authCust.mjs CUST_SEQ_CONTRACT_EXPIRED).
  //   0으로 떨어뜨리면 사내(전 거래처)가 되므로 반드시 거부해야 한다.
  if (sess === -1) throw new Error('협력사 계약이 만료되어 조회 권한이 없습니다');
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

// mssql은 동명 중복 컬럼을 배열로 병합한다(evdm_SSCMSFCWorkOrderQuery CustSeq 2회 SELECT 실측 —
// docs/scm-web/probes/osp_orders_equiv.md). 배열이면 전 요소 동일할 때만 그 값, 불일치는 NaN(안전측 배제).
function custSeqOf(row) {
  const v = row?.CustSeq;
  if (Array.isArray(v)) {
    if (v.length === 0) return NaN;
    const first = Number(v[0]);
    return v.every((x) => Number(x) === first) ? first : NaN;
  }
  return Number(v);
}

// SP CustSeq 필터 무효 실측(docs/scm-web/probes/pilot_prod_equiv.md) — 앱 레이어에서 강제.
// forced 여부와 무관하게 custSeq≠0이면 해당 거래처 행만 통과 (사내가 특정 거래처 필터를 걸어도 동일 적용).
// SP 텍스트 정상≠런타임 보증(T8 교훈) — 모든 SCM 조회 경로에 일괄 적용.
export function enforceCustScope(rows, scope) {
  if (!scope || !Number.isInteger(scope.custSeq)) throw new Error('scope.custSeq 필요');
  if (scope.custSeq === 0) return rows;
  return rows.filter((r) => custSeqOf(r) === scope.custSeq);
}
