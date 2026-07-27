// GET /api/scm/osp-service-fees/list — 세션 필수, 거래처 서버 강제, 날짜 필수.
// ★이 화면은 SP가 @UserSeq로 스코핑을 산정한다 — 세션 UserSeq 전달이 기능의 전제.
import { getPool } from '../../../../lib/db.mjs';
import { requireScmSession, resolveCustScope } from '../../../../lib/scm/scope.mjs';
import { queryOspServiceFees, validateOspFeeFilters } from '../../../../lib/scm/ospServiceFees.mjs';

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
    factUnit: req.query.factUnit, deptName: req.query.deptName,
    goodItemNo: req.query.goodItemNo, goodItemName: req.query.goodItemName,
    procName: req.query.procName,
  };
  const invalid = validateOspFeeFilters(filters);
  if (invalid) return res.status(400).json({ error: invalid });

  try {
    const pool = await getPool();
    const rows = await queryOspServiceFees(pool, session, filters, scope);
    res.status(200).json({ rows, total: rows.length, scope: { custSeq: scope.custSeq, forced: scope.forced } });
  } catch (e) {
    console.error('scm osp-service-fees error:', e.message);
    res.status(500).json({ error: '조회 중 오류가 발생했습니다' });
  }
}
