// GET /api/scm/order-status/list — 세션 필수, CustSeq 서버 강제, 날짜 필수(전기간 스캔 차단).
import { getPool } from '../../../../lib/db.mjs';
import { requireScmSession, resolveCustScope } from '../../../../lib/scm/scope.mjs';
import { queryOrderStatus, validateOrderStatusFilters } from '../../../../lib/scm/orderStatus.mjs';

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
  const filters = {
    dateFr: req.query.dateFr, dateTo: req.query.dateTo,
    itemNo: req.query.itemNo, itemName: req.query.itemName, spec: req.query.spec,
    deptName: req.query.deptName, whName: req.query.whName,
    delvStatus: req.query.delvStatus, orderC: req.query.orderC,
  };
  const invalid = validateOrderStatusFilters(filters);
  if (invalid) return res.status(400).json({ error: invalid });

  try {
    const pool = await getPool();
    const rows = await queryOrderStatus(pool, session, filters, scope);
    res.status(200).json({ rows, total: rows.length, scope: { custSeq: scope.custSeq, forced: scope.forced } });
  } catch (e) {
    console.error('scm order-status error:', e.message);
    res.status(500).json({ error: '조회 중 오류가 발생했습니다' });
  }
}
