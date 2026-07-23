// GET /api/scm/work-report/reports?workOrderNo&dateFr&dateTo — 세션 필수, CustSeq 서버 강제(scope.mjs).
// _SPDSFCWorkReportQuery(기등재, prodResults.mjs와 동일 SP) — 출력 CustSeq 실귀속(wr_contract.md §4).
import { getPool } from '../../../../lib/db.mjs';
import { requireScmSession, resolveCustScope } from '../../../../lib/scm/scope.mjs';
import { queryReports } from '../../../../lib/scm/workReport.mjs';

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
    const rows = await queryReports(pool, session, {
      workOrderNo: req.query.workOrderNo,
      dateFr: req.query.dateFr,
      dateTo: req.query.dateTo,
    }, scope);
    res.status(200).json({ rows, scope: { custSeq: scope.custSeq, forced: scope.forced } });
  } catch (e) {
    console.error('scm work-report reports error:', e.message);
    res.status(500).json({ error: '조회 중 오류가 발생했습니다' });
  }
}
