// GET /api/scm/exam-plans/list — 출장검사계획등록현황(2002641). 세션 필수, 날짜 필수.
// ★이 화면의 SP 에는 거래처 필터가 없다 — 스코핑은 enforceCustScope 앱 필터가 단독으로 담당한다.
//   따라서 scope 산출에 실패하면 조회를 진행하지 않고 401 로 끊는다(폴백으로 전사 조회 금지).
import { getPool } from '../../../../lib/db.mjs';
import { requireScmSession, resolveCustScope } from '../../../../lib/scm/scope.mjs';
import { queryExamPlans, validateExamPlansFilters } from '../../../../lib/scm/examPlans.mjs';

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
    dateFr: req.query.dateFr,
    dateTo: req.query.dateTo,
    itemNo: req.query.itemNo,
    itemName: req.query.itemName,
  };
  const invalid = validateExamPlansFilters(filters);
  if (invalid) return res.status(400).json({ error: invalid });

  try {
    const pool = await getPool();
    const rows = await queryExamPlans(pool, session, filters, scope);
    res.status(200).json({ rows, total: rows.length, scope: { custSeq: scope.custSeq, forced: scope.forced } });
  } catch (e) {
    console.error('scm exam-plans error:', e.message);
    res.status(500).json({ error: '조회 중 오류가 발생했습니다' });
  }
}
