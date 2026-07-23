// GET /api/scm/work-report/order-detail?workOrderSeq&workOrderSerl — 세션 필수, CustSeq 서버 강제(scope.mjs).
// evdm_SSCMSFCWorkOrderQuery를 키 한정으로 EXEC(wr_contract.md §11-1) — "작업지시 상세" 데이터 소스.
import { getPool } from '../../../../lib/db.mjs';
import { requireScmSession, resolveCustScope } from '../../../../lib/scm/scope.mjs';
import { queryOrderDetail, KeyValidationError } from '../../../../lib/scm/workReport.mjs';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'method' });
  const session = requireScmSession(req);
  if (!session) return res.status(401).json({ error: '로그인이 필요합니다' });
  let scope;
  try {
    scope = resolveCustScope(session, req.query.custSeq);
  } catch (e) {
    console.error('scm scope error:', e.message);
    return res.status(401).json({ error: '세션이 유효하지 않습니다. 다시 로그인하세요.' });
  }
  try {
    const pool = await getPool();
    const rows = await queryOrderDetail(pool, session, {
      workOrderSeq: req.query.workOrderSeq,
      workOrderSerl: req.query.workOrderSerl,
    }, scope);
    res.status(200).json({ rows, scope: { custSeq: scope.custSeq, forced: scope.forced } });
  } catch (e) {
    if (e instanceof KeyValidationError) {
      return res.status(400).json({ error: e.message });
    }
    console.error('scm work-report order-detail error:', e.message);
    res.status(500).json({ error: '조회 중 오류가 발생했습니다' });
  }
}
