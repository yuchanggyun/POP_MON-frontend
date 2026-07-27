// GET /api/scm/purchase-ledger/list — 세션 필수, CustSeq 서버 강제, 날짜 필수.
// ★원본 SP는 외주계약형 협력사를 스코핑하지 못한다(probe purchase_ledger_contract.md §3).
//   scope 강제주입 + enforceCustScope 가 그 결함의 방어선이다 — 우회 경로를 만들지 말 것.
import { getPool } from '../../../../lib/db.mjs';
import { requireScmSession, resolveCustScope } from '../../../../lib/scm/scope.mjs';
import { queryPurchaseLedger, validatePurchaseLedgerFilters } from '../../../../lib/scm/purchaseLedger.mjs';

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
    invoiceNo: req.query.invoiceNo, itemNo: req.query.itemNo,
    custNo: req.query.custNo, pjtName: req.query.pjtName, pjtNo: req.query.pjtNo,
    wbsName: req.query.wbsName, sourceNo: req.query.sourceNo, sourceRefNo: req.query.sourceRefNo,
    bizUnit: req.query.bizUnit, outKind: req.query.outKind, deptSeq: req.query.deptSeq,
    empSeq: req.query.empSeq, itemSeq: req.query.itemSeq, whSeq: req.query.whSeq,
    progressType: req.query.progressType, expKind: req.query.expKind,
    sourceTableSeq: req.query.sourceTableSeq,
  };
  const invalid = validatePurchaseLedgerFilters(filters);
  if (invalid) return res.status(400).json({ error: invalid });

  try {
    const pool = await getPool();
    const rows = await queryPurchaseLedger(pool, session, filters, scope);
    res.status(200).json({ rows, total: rows.length, scope: { custSeq: scope.custSeq, forced: scope.forced } });
  } catch (e) {
    console.error('scm purchase-ledger error:', e.message);
    res.status(500).json({ error: '조회 중 오류가 발생했습니다' });
  }
}
