// POST /api/bom-hub-mgmt/write — BOMHub 관리(2003430) 쓰기 4액션 단일 엔드포인트.
// 가드 순서(정본, T5 컨트롤러 확정 2026-08-03 — 브리프 초안의 권한/바디 순서보다 이쪽이 정본):
//   POST(405) → sameOrigin(403 ORIGIN) → 게이트(403 GATE_OFF) → requireSession(401 NO_SESSION)
//   → body 검증(400 BAD_PARAM, DB 무접촉) → 화면권한 대조(403, DB 조회) → in-flight 락(withMgmtLock, 409 BUSY).
// in-flight 락은 반드시 withMgmtLock(T4 export)로만 감싼다 — tryAcquireMgmtLock 직접 호출 금지
// (try/finally가 withMgmtLock 내부에 있어 fn이 throw해도 락이 영구 점유되지 않는다).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { requireSession } from '../../../lib/erp/reqSession.mjs';
// @ts-ignore
import { sameOrigin } from '../../../lib/erp/guard.mjs';
// @ts-ignore
import { fetchUserPgmSecu } from '../../../lib/erp/menu.mjs';
// @ts-ignore
import {
  MGMT_PGM_SEQ, isMgmtWriteEnabled, withMgmtLock,
  ACTION_SPECS, coerceRow, execMgmtChain,
} from '../../../lib/bomHubMgmtWrite.mjs';

const ROWS_MAX = 500;

// execMgmtChain 코드 유니온(GATE_OFF/BAD_ACTION/BAD_TAG/EMPTY_ROWS/TOO_MANY_ROWS/MISSING_KEY/BAD_USER/
// CONFLICT/SP_REJECTED) + withMgmtLock의 BUSY → HTTP 매핑. CONFLICT·SP_REJECTED·BUSY=409(재시도 가능한
// 충돌류), GATE_OFF=403, 그 외 구조화 실패는 전부 400(입력/상태 오류). 인프라 예외는 라우트가 throw를
// catch해 500으로 매핑한다(아래 handler 참조) — 이 함수는 execMgmtChain이 반환한 코드에만 적용된다.
function statusFor(code: string): number {
  if (code === 'CONFLICT' || code === 'SP_REJECTED' || code === 'BUSY') return 409;
  if (code === 'GATE_OFF') return 403;
  return 400;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ ok: false, code: 'METHOD', error: 'POST 만 허용합니다' }); }
  if (!sameOrigin(req)) return res.status(403).json({ ok: false, code: 'ORIGIN', error: '동일 출처 아님' });
  if (!isMgmtWriteEnabled()) return res.status(403).json({ ok: false, code: 'GATE_OFF', error: '쓰기 경로가 비활성화되어 있습니다 (BOMHUB_MGMT_WRITE_ENABLED).' });
  const sess = requireSession(req);
  if (!sess) return res.status(401).json({ ok: false, code: 'NO_SESSION', error: '로그인이 필요합니다' });

  const spec = Object.prototype.hasOwnProperty.call(ACTION_SPECS, String(req.body?.action ?? ''))
    ? ACTION_SPECS[String(req.body?.action ?? '')]
    : undefined;
  if (!spec) return res.status(400).json({ ok: false, code: 'BAD_PARAM', error: '알 수 없는 action' });
  const rawRows = Array.isArray(req.body?.rows) ? req.body.rows : [];
  if (!rawRows.length || rawRows.length > ROWS_MAX) {
    return res.status(400).json({ ok: false, code: 'BAD_PARAM', error: `rows 1~${ROWS_MAX}행` });
  }
  const rows: Record<string, unknown>[] = [];
  for (let i = 0; i < rawRows.length; i += 1) {
    const raw = rawRows[i];
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      return res.status(400).json({ ok: false, code: 'BAD_PARAM', error: `rows[${i}] 형식 오류(객체 필요)` });
    }
    const { row, err } = coerceRow(spec, raw);
    if (err) return res.status(400).json({ ok: false, code: 'BAD_PARAM', error: `rows[${i}] ${err}` });
    rows.push(row);
  }

  // ERP 화면권한 대조(DB 조회): Secu '1'=사용만 쓰기 허용, '2'=읽기전용 거부, 미부여=권한없음.
  const secu = (await fetchUserPgmSecu(sess.companySeq ?? 1, sess.userSeq)).get(MGMT_PGM_SEQ);
  if (secu !== '1') {
    return res.status(403).json({ ok: false, code: secu === '2' ? 'READONLY' : 'NO_PGM_PERM', error: 'BOMHub관리 쓰기 권한이 없습니다' });
  }

  try {
    const r = await withMgmtLock(async () => {
      const pool = await getPool();
      // opts(5번째 인자, {dryRun, onBeforeRollback} 등)는 이 호출에서 절대 전달하지 않는다 —
      // dryRun/훅은 리허설 스크립트(bomHubMgmt.rehearsal.mjs) 전용이며, 이 라우트가 항상 commit
      // 경로로만 동작해야 하는 불변식을 지킨다(외부 입력으로 opts를 열지 말 것).
      return execMgmtChain(pool, spec.chain, rows, sess.userSeq);
    });
    if (!r.ok) return res.status(statusFor(r.code)).json(r);
    return res.status(200).json(r);
  } catch (e: any) {
    console.error('[bom-hub-mgmt/write]', e);
    return res.status(500).json({ ok: false, code: e?.rollbackFailed ? 'ROLLBACK_FAILED' : 'DB_ERROR', error: '저장 실패' });
  }
}
