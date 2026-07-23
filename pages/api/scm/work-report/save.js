// POST /api/scm/work-report/save — 저장 스텁. 서브2 통제검증 전까지 무조건 403 GATE_OFF.
// GET /api/scm/work-report/save — 게이트 상태 조회(pu-poreq status.ts 패턴), {writeEnabled:false}.
// ⚠ 이 라우트엔 DB 접근 코드를 절대 넣지 않는다(브리프 §4) — 세션 유무만 확인하고 즉시 403/401 응답.
import { requireScmSession } from '../../../../lib/scm/scope.mjs';

export default function handler(req, res) {
  if (req.method === 'GET') {
    return res.status(200).json({ writeEnabled: false });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const session = requireScmSession(req);
  if (!session) return res.status(401).json({ error: '로그인이 필요합니다' });
  return res.status(403).json({
    error: 'GATE_OFF',
    message: '저장은 아직 개방 전입니다(서브2 통제검증 후 개방)',
  });
}
