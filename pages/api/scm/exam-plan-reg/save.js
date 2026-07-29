// POST /api/scm/exam-plan-reg/save — 출장검사계획 등록(쓰기). SCM Phase 2.
//
// ★순서가 계약이다: sameOrigin → 세션 → scope → 입력검증 → **소유 선검증** → 게이트 → 실행.
//   게이트를 앞에 두면 "게이트가 결함을 마스킹"한다(bomhub-prep 교훈) — 게이트 OFF 상태에서도
//   입력 오류(400)·타사 키(404)가 정상적으로 발화해야 배선을 실증할 수 있다.
import { getPool } from '../../../../lib/db.mjs';
import { requireScmSession, resolveCustScope } from '../../../../lib/scm/scope.mjs';
import {
  queryExamCandidates, buildExamSaveRow, saveExamReg, isExamWriteEnabled,
} from '../../../../lib/scm/examReg.mjs';

function sameOrigin(req) {
  const host = req.headers.host;
  for (const h of [req.headers.origin, req.headers.referer]) {
    if (!h) continue;
    try { if (new URL(h).host !== host) return false; } catch { return false; }
  }
  return true;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  if (!sameOrigin(req)) return res.status(403).json({ error: 'cross-origin 요청은 허용되지 않습니다' });

  const session = requireScmSession(req);
  if (!session) return res.status(401).json({ error: '로그인이 필요합니다' });
  let scope;
  try {
    scope = resolveCustScope(session, undefined); // 쓰기 경로는 요청 custSeq를 아예 받지 않는다
  } catch (e) {
    console.error('scm scope error:', e.message);
    return res.status(401).json({ error: '세션이 유효하지 않습니다. 다시 로그인하세요.' });
  }

  const { key, form } = req.body ?? {};
  const seq = Number(key?.seq);
  if (!Number.isInteger(seq) || seq <= 0) {
    return res.status(400).json({ error: '대상 수주(Seq)가 지정되지 않았습니다' });
  }

  try {
    const pool = await getPool();

    // ── 소유 선검증: 세션 스코프로 조회한 결과 안에 그 Seq가 있어야 한다.
    //    협력사가 남의 수주 키를 찍어 보내도 여기서 404로 끊긴다(게이트보다 앞).
    const candidates = await queryExamCandidates(pool, session, {
      dateFr: form?.dateFr, dateTo: form?.dateTo,
    }, scope);
    const picked = candidates.find((r) => Number(r.Seq) === seq);
    if (!picked) {
      return res.status(404).json({ error: '대상 수주를 찾을 수 없거나 조회 권한이 없습니다' });
    }

    // ── 입력 계약 검증 (게이트 앞 — 게이트가 입력 결함을 가리지 않게)
    let row;
    try {
      row = buildExamSaveRow(picked, form);
    } catch (e) {
      return res.status(400).json({ error: e.message });
    }

    // ── 쓰기 게이트 (코드상수 AND env). saveExamReg 내부에서도 재확인하지만
    //    여기서 명시적으로 응답 코드를 준다.
    if (!isExamWriteEnabled()) {
      return res.status(403).json({
        error: 'GATE_OFF',
        detail: '쓰기 경로가 비활성화되어 있습니다 (SCM_EXAM_WRITE_ENABLED + 코드 상수).',
        wouldWrite: { ...row }, // 게이트 OFF 상태에서 배선을 실증할 수 있게 무엇을 쓸지 보여준다
      });
    }

    const result = await saveExamReg(pool, session, row);
    if (!result.ok) {
      return res.status(400).json({ error: '저장이 거부되었습니다', rows: result.rows });
    }
    return res.status(200).json({ ok: true, rows: result.rows });
  } catch (e) {
    console.error('scm exam-plan-reg save error:', e.message);
    return res.status(500).json({ error: '저장 중 오류가 발생했습니다' });
  }
}
