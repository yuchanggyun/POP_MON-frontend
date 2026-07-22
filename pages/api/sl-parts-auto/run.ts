// POST /api/sl-parts-auto/run — 부품판매 자동 파이프라인 [일괄 진행] 실행(명세서 단계).
// 게이트: SL_PARTS_AUTO_WRITE_INVOICE !== 'true' → 403 GATE_OFF (기본 미설정=OFF).
//   ⚠ 엔진 게이트 INVOICE_WRITE_ENABLED(ksXmlWrite.mjs)는 /sl-invoice용으로 이미 운영 개방
//   상태(2026-07-20)라 방어층으로 세지 않는다 — 이 라우트의 실방어는 아래 게이트다(플랜 Task5).
// 실방어 3중 = 버튼 disabled(UI, Task6) + 이 API의 403 GATE_OFF + 이력 0행(게이트 OFF에서
//   runInvoiceStep 자체가 호출되지 않으므로 EVDM_TSLPartsAutoRun*에 아무 행도 안 생긴다).
// 선례 계약(순서: POST→sameOrigin→게이트→세션→body): pages/api/bom-hub-prep/save-item.ts
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { requireSession } from '../../../lib/erp/reqSession.mjs';
// @ts-ignore
import { sameOrigin } from '../../../lib/erp/guard.mjs';
// @ts-ignore
import { runInvoiceStep, isPartsAutoInvoiceWriteEnabled } from '../../../lib/slPartsAutoRun.mjs';

type Ok = { ok: true; data: { runSeq: number; results: any[] } };
type Err = { ok: false; error: string; code: string };

const MAX_ORDERS = 50;

function toPosInt(v: unknown): number | null {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'POST only', code: 'METHOD' });
  }
  if (!sameOrigin(req)) {
    return res.status(403).json({ ok: false, error: 'origin', code: 'ORIGIN' });
  }
  // 게이트 최우선(세션/본문 파싱보다 먼저) — 기본 OFF, 미설정/'true' 외 값 전부 403.
  if (!isPartsAutoInvoiceWriteEnabled()) {
    return res.status(403).json({
      ok: false, error: '쓰기 경로가 비활성화되어 있습니다 (SL_PARTS_AUTO_WRITE_INVOICE)', code: 'GATE_OFF',
    });
  }
  const sess = requireSession(req);
  if (!sess) {
    return res.status(401).json({ ok: false, error: '로그인 필요', code: 'NO_SESSION' });
  }

  const body = req.body ?? {};
  const rawOrderSeqs = body.orderSeqs;
  if (!Array.isArray(rawOrderSeqs) || rawOrderSeqs.length === 0 || rawOrderSeqs.length > MAX_ORDERS) {
    return res.status(400).json({
      ok: false, error: `orderSeqs는 1~${MAX_ORDERS}건의 배열이어야 합니다`, code: 'BAD_PARAM',
    });
  }
  const orderSeqs: number[] = [];
  for (const raw of rawOrderSeqs) {
    const n = toPosInt(raw);
    if (n === null) {
      return res.status(400).json({ ok: false, error: `orderSeqs에 유효하지 않은 값: ${JSON.stringify(raw)}`, code: 'BAD_PARAM' });
    }
    orderSeqs.push(n);
  }
  // 중복 제거 — 같은 orderSeq가 두 번 들어오면 재조회 스냅샷 1회로 캐시된 판정에 걸려
  // 명세서가 두 번 생성될 수 있다(runInvoiceStep은 요청 목록을 그대로 순회). 방어는 여기서.
  const uniqueOrderSeqs = [...new Set(orderSeqs)];

  try {
    const pool = await getPool();
    const out = await runInvoiceStep(pool, uniqueOrderSeqs, sess.userSeq);
    return res.status(200).json({ ok: true, data: { runSeq: out.runSeq, results: out.results } });
  } catch (e: any) {
    console.error('[sl-parts-auto/run]', e);
    return res.status(500).json({ ok: false, error: '일괄 진행 실행 실패', code: 'DB_ERROR' });
  }
}
