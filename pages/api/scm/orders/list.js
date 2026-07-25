// GET /api/scm/orders/list — 세션 필수, CustSeq 서버 강제(scope.mjs), 날짜 필수(전기간 스캔 차단).
import { getPool } from '../../../../lib/db.mjs';
import { requireScmSession, resolveCustScope } from '../../../../lib/scm/scope.mjs';
import { queryOrders, validateOrderFilters } from '../../../../lib/scm/orders.mjs';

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
    delvStatus: req.query.delvStatus, orderC: req.query.orderC, poNo: req.query.poNo,
  };
  // 원화면과 의도적 차이 — 빈 날짜는 전기간 66,053행/228.9s (probe §5, 계획 설계결정 1).
  const invalid = validateOrderFilters(filters);
  if (invalid) return res.status(400).json({ error: invalid });

  try {
    const pool = await getPool();
    const rows = await queryOrders(pool, session, filters, scope);
    // 절단 없음 — total은 항상 rows.length (설계결정 2).
    res.status(200).json({ rows, total: rows.length, scope: { custSeq: scope.custSeq, forced: scope.forced } });
  } catch (e) {
    console.error('scm orders error:', e.message);
    res.status(500).json({ error: '조회 중 오류가 발생했습니다' });
  }
}
