// GET /api/scm/label-print/list — 라벨출력(2002696) 거래명세서_SCM 브랜치.
//
// ★이 화면에는 앱 필터(enforceCustScope)를 쓸 수 없다 — 조회 SP 출력에 거래처 식별자가 없다.
//   스코핑은 **소유 선검증**이 전담하므로, 검증 실패 시 조회 자체를 하지 않고 404 로 끊는다.
//   (조회 후 거르는 방식은 불가능하다. 거를 근거가 결과에 없다.)
import { getPool } from '../../../../lib/db.mjs';
import { requireScmSession, resolveCustScope } from '../../../../lib/scm/scope.mjs';
import {
  resolveDealOwnership, checkDealScope, queryLabelRows, buildPrintRows, expandLabels,
} from '../../../../lib/scm/labelPrint.mjs';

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

  const seq = Number(req.query.seq);
  if (!Number.isInteger(seq) || seq <= 0) {
    return res.status(400).json({ error: '거래명세서 순번(seq)이 필요합니다. 거래명세서현황에서 선택해 주세요.' });
  }
  // 행 인덱스별 라벨 장수: "0:3,1:2" (미지정 행은 1장)
  const qtyByIndex = {};
  for (const pair of String(req.query.qty ?? '').split(',')) {
    const [i, n] = pair.split(':');
    if (i !== undefined && n !== undefined) qtyByIndex[Number(i)] = Number(n);
  }
  const flags = {
    isOtherItemNo: req.query.isOtherItemNo, isOldItemNo: req.query.isOldItemNo,
    isUseEA: req.query.isUseEA, isOrigin: req.query.isOrigin,
    isLocation: req.query.isLocation, isLocationNo: req.query.isLocationNo,
    isClass: req.query.isClass, isPrintDate: req.query.isPrintDate,
  };

  try {
    const pool = await getPool();
    // ① 소유 선검증 — 조회보다 먼저. 게이트가 결함을 마스킹하지 않도록 입력 검증은 위에서 끝냈다.
    const ownership = await resolveDealOwnership(pool, seq, Number(session.companySeq) || 1);
    const denied = checkDealScope(ownership, scope);
    if (denied) return res.status(404).json({ error: denied });

    // ② 조회 → ③ 라벨 전개(원본 SP — 타이포스 하드코딩 조인 보존)
    const rows = await queryLabelRows(pool, session, seq);
    const labels = await expandLabels(pool, buildPrintRows(rows, flags, qtyByIndex));

    res.status(200).json({
      rows, labels, total: rows.length, labelCount: labels.length,
      deal: { seq: ownership.seq, dealNo: ownership.dealNo, custSeq: ownership.custSeqs[0] ?? null },
      scope: { custSeq: scope.custSeq, forced: scope.forced },
    });
  } catch (e) {
    console.error('scm label-print error:', e.message);
    res.status(500).json({ error: '조회 중 오류가 발생했습니다' });
  }
}
