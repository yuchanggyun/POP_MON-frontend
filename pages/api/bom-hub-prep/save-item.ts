// POST /api/bom-hub-prep/save-item — 관리그룹 1행 상태·사유·회신·담당·기한 저장. 쓰기.
// 게이트 PREP_WRITE_ENABLED !== 'true' → 403. 로그인 세션 필수(401). 신규 2테이블에만 DML.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { requireSession } from '../../../lib/erp/reqSession.mjs';
// @ts-ignore
import { sameOrigin } from '../../../lib/erp/guard.mjs';
// @ts-ignore
import { isPrepWriteEnabled, savePrepItem } from '../../../lib/specPrepWrite.mjs';
// @ts-ignore
import { PREP_STATUS } from '../../../lib/specPrepCodes.mjs';

type Ok = { ok: true; data: { changed: number } };
type Err = { ok: false; error: string; code: string };

const STATUS_SET = new Set(PREP_STATUS.map((s: any) => s.value));

function toPosInt(v: unknown): number | null {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only', code: 'METHOD' });
  if (!sameOrigin(req)) return res.status(403).json({ ok: false, error: 'origin', code: 'ORIGIN' });
  if (!isPrepWriteEnabled()) return res.status(403).json({ ok: false, error: '쓰기 비활성(PREP_WRITE_ENABLED)', code: 'GATE_OFF' });
  const sess = requireSession(req);
  if (!sess) return res.status(401).json({ ok: false, error: '로그인 필요', code: 'NO_SESSION' });

  const b = req.body || {};
  const orderInfoSeq = toPosInt(b.orderInfoSeq);
  const specSerl = toPosInt(b.specSerl);
  if (!orderInfoSeq || !specSerl) return res.status(400).json({ ok: false, error: 'orderInfoSeq/specSerl 필수', code: 'BAD_PARAM' });

  // 상태코드 화이트리스트 (빈값 허용 = 미지정)
  if (b.prepStatus !== null && b.prepStatus !== undefined && b.prepStatus !== '' && !STATUS_SET.has(Number(b.prepStatus))) {
    return res.status(400).json({ ok: false, error: '상태코드 오류', code: 'BAD_STATUS' });
  }
  // 길이 가드
  const reason = b.pendingReason == null ? '' : String(b.pendingReason);
  const reply = b.replyNote == null ? '' : String(b.replyNote);
  if (reason.length > 1000 || reply.length > 1000) return res.status(400).json({ ok: false, error: '길이 초과(1000)', code: 'TOO_LONG' });
  const dueDate = b.dueDate == null ? '' : String(b.dueDate);
  if (dueDate && !/^\d{8}$/.test(dueDate)) return res.status(400).json({ ok: false, error: 'DueDate 형식(YYYYMMDD)', code: 'BAD_DATE' });

  try {
    const pool = await getPool();
    const out = await savePrepItem(pool, {
      companySeq: 1, // 조회 경로가 전부 CompanySeq=1 하드코딩 → 쓰기 키도 1로 맞춰야 조회에 보임(단일회사)
      orderInfoSeq, specSerl,
      prepStatus: b.prepStatus, pendingReason: reason, replyNote: reply,
      ownerUserSeq: b.ownerUserSeq, dueDate,
    }, sess.userSeq);
    return res.status(200).json({ ok: true, data: { changed: out.changed } });
  } catch (e: any) {
    console.error('[bom-hub-prep/save-item]', e);
    return res.status(500).json({ ok: false, error: '저장 실패', code: 'DB_ERROR' });
  }
}
