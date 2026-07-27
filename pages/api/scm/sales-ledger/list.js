// GET /api/scm/sales-ledger/list — 세션 필수, CustSeq 서버 강제, 날짜 필수.
import { getPool } from '../../../../lib/db.mjs';
import { requireScmSession, resolveCustScope } from '../../../../lib/scm/scope.mjs';
import { querySalesLedger, validateSalesLedgerFilters } from '../../../../lib/scm/salesLedger.mjs';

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
    poNo: req.query.poNo, delvInNo: req.query.delvInNo, delvNo: req.query.delvNo,
    pjtName: req.query.pjtName, pjtNo: req.query.pjtNo,
    whSeq: req.query.whSeq, bizUnit: req.query.bizUnit,
    deptSeq: req.query.deptSeq, empSeq: req.query.empSeq,
    assetKind: req.query.assetKind, impType: req.query.impType, delvInType: req.query.delvInType,
    topUnitName: req.query.topUnitName, topUnitNo: req.query.topUnitNo,
  };
  const invalid = validateSalesLedgerFilters(filters);
  if (invalid) return res.status(400).json({ error: invalid });

  try {
    const pool = await getPool();
    const rows = await querySalesLedger(pool, session, filters, scope);
    res.status(200).json({ rows, total: rows.length, scope: { custSeq: scope.custSeq, forced: scope.forced } });
  } catch (e) {
    console.error('scm sales-ledger error:', e.message);
    res.status(500).json({ error: '조회 중 오류가 발생했습니다' });
  }
}
