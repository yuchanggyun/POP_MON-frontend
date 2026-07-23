// POST /api/scm/work-report/save — 화면 2002609 저장(m2 Save) 실배선.
// ⚠ 게이트(SCM_WR_WRITE_ENABLED) 개방 전 docs/scm-web/probes/wr_control_plan.md §5.2 BLOCKED 2건
//   (2909 헤더 19 NOT NULL 필드 소싱 · _SLGInOutDailyBatch BizUnit 소스) 해결 필수 — 미해결 개방 시
//   NOT NULL 위반으로 안전 실패(rollback)하나 통제 1건을 허비한다.
// GET /api/scm/work-report/save — 게이트 상태 조회 {writeEnabled}.
// 순서 고정(scm-wr2-task-3-brief.md Step2): sameOrigin(403) → 세션(401) → resolveCustScope(401) →
//   입력 키 파싱(400, DB 미접촉) → 소유 선검증(queryOrderDetail 1행 이상, 아니면 404) →
//   isWrWriteEnabled() false면 403 GATE_OFF(현행 문구 유지) → (개방 시) buildSaveRows 검증(400) →
//   execWrSaveChain(pool,initialRow,userSeq) → {ok:true, rows} 또는 Check 실패 400.
// [T3b] execWrWriteChain(pool,'save',rows,userSeq)(제네릭 _runChain, echo 전파)에서 execWrSaveChain(전용
//   실행기, 스텝별 buildStepEnvelope)로 교체 — 제네릭 echo로는 스텝마다 다른 DataBlock 계약(2639/2909/
//   4422/3181/2619)이 살아남지 못함이 T3 리뷰로 확정됐다(ksXmlWrite.mjs WR 섹션 주석 참조).
//   buildSaveRows는 여전히 행 1건 배열을 반환하므로 그 [0]을 initialRow로 넘긴다.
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
import { execWrSaveChain, isWrWriteEnabled, firstErrorMessage } from '../../../../lib/ksXmlWrite.mjs';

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

    let initialRow;
    try {
      initialRow = buildSaveRows(body, ownerRows[0], session, scope)[0];
    } catch (e) {
      if (e instanceof SaveValidationError) return res.status(400).json({ error: e.message });
      throw e;
    }

    const result = await execWrSaveChain(pool, initialRow, session.userSeq);
    if (!result.ok) {
      return res.status(400).json({ error: firstErrorMessage(result.rows) });
    }
    return res.status(200).json({ ok: true, rows: result.rows });
  } catch (e) {
    console.error('scm work-report save error:', e.message);
    return res.status(500).json({ error: '저장 처리 중 오류가 발생했습니다' });
  }
}
