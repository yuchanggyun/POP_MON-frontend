// GET /api/scm/deal-statements/list — 세션 필수, CustSeq 서버 강제(scope.mjs).
import { getPool } from '../../../../lib/db.mjs';
import { requireScmSession, resolveCustScope } from '../../../../lib/scm/scope.mjs';
import { queryDealStatements } from '../../../../lib/scm/dealStatements.mjs';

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
    const rows = await queryDealStatements(pool, session, {
      dateFr: req.query.dateFr, dateTo: req.query.dateTo,
      itemNo: req.query.itemNo, itemName: req.query.itemName,
      dealNo: req.query.dealNo, poNo: req.query.poNo,
    }, scope);
    res.status(200).json({ rows, scope: { custSeq: scope.custSeq, forced: scope.forced } });
  } catch (e) {
    console.error('scm deal-statements error:', e.message);
    res.status(500).json({ error: '조회 중 오류가 발생했습니다' });
  }
}
