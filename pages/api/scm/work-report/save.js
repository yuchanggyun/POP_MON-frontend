// POST /api/scm/work-report/save — 화면 2002609 저장(m2 Save) 실배선.
// GET /api/scm/work-report/save — 게이트 상태 조회 {writeEnabled}.
// 순서 고정(scm-wr2-task-3-brief.md Step2): sameOrigin(403) → 세션(401) → resolveCustScope(401) →
//   입력 키 파싱(400, DB 미접촉) → 소유 선검증(queryOrderDetail 1행 이상, 아니면 404) →
//   isWrWriteEnabled() false면 403 GATE_OFF(현행 문구 유지) → (개방 시) buildSaveRows 검증(400) →
//   execWrWriteChain(pool,'save',rows,userSeq) → {ok:true, rows} 또는 Check 실패 400.
// deps.getPool 오버라이드는 테스트 전용(운영 호출 handler(req,res)는 항상 기본 getPool 사용) —
//   poisoned pool로 "게이트 ON인데 실제 DB 쓰기는 없음"을 증명하는 테스트가 이 자리로 주입한다.
import { getPool } from '../../../../lib/db.mjs';
import { sameOrigin } from '../../../../lib/erp/guard.mjs';
import { requireScmSession, resolveCustScope } from '../../../../lib/scm/scope.mjs';
import {
  queryOrderDetail,
  requireWorkOrderKeys,
  buildSaveRows,
  KeyValidationError,
  SaveValidationError,
} from '../../../../lib/scm/workReport.mjs';
import { execWrWriteChain, isWrWriteEnabled, firstErrorMessage } from '../../../../lib/ksXmlWrite.mjs';

export default async function handler(req, res, deps = {}) {
  if (req.method === 'GET') {
    return res.status(200).json({ writeEnabled: isWrWriteEnabled() });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });

  if (!sameOrigin(req)) {
    return res.status(403).json({ error: '허용되지 않은 요청 출처입니다' });
  }

  const session = requireScmSession(req);
  if (!session) return res.status(401).json({ error: '로그인이 필요합니다' });

  let scope;
  try {
    scope = resolveCustScope(session, req.body?.custSeq);
  } catch (e) {
    console.error('scm scope error:', e.message);
    return res.status(401).json({ error: '세션이 유효하지 않습니다. 다시 로그인하세요.' });
  }

  const body = req.body ?? {};

  // 입력 키 파싱 — DB 접촉 전에 형식만 먼저 검증(브리프 순서). 실패 시 getPool조차 호출하지 않는다.
  let keys;
  try {
    keys = requireWorkOrderKeys({ workOrderSeq: body.workOrderSeq, workOrderSerl: body.workOrderSerl });
  } catch (e) {
    if (e instanceof KeyValidationError) return res.status(400).json({ error: e.message });
    throw e;
  }

  const getPoolFn = deps.getPool || getPool;
  try {
    const pool = await getPoolFn();

    // 소유 선검증 — 이 세션(거래처 스코프)이 해당 지시를 조회할 수 있는지 먼저 확인.
    const ownerRows = await queryOrderDetail(pool, session, keys, scope);
    if (!Array.isArray(ownerRows) || ownerRows.length === 0) {
      return res.status(404).json({ error: '지시를 찾을 수 없습니다' });
    }

    if (!isWrWriteEnabled()) {
      return res.status(403).json({
        error: 'GATE_OFF',
        message: '저장은 아직 개방 전입니다(서브2 통제검증 후 개방)',
      });
    }

    let rows;
    try {
      rows = buildSaveRows(body, ownerRows[0], session, scope);
    } catch (e) {
      if (e instanceof SaveValidationError) return res.status(400).json({ error: e.message });
      throw e;
    }

    const result = await execWrWriteChain(pool, 'save', rows, session.userSeq);
    if (!result.ok) {
      return res.status(400).json({ error: firstErrorMessage(result.rows) });
    }
    return res.status(200).json({ ok: true, rows: result.rows });
  } catch (e) {
    console.error('scm work-report save error:', e.message);
    return res.status(500).json({ error: '저장 처리 중 오류가 발생했습니다' });
  }
}
