// POST /api/sl-parts-auto/run — 부품판매 자동 파이프라인 [일괄 진행] 실행(명세서 Step1 + 출고확정 Step2).
// 게이트: [Phase 3 Task 4] 단계별 독립 게이트로 확장 — SL_PARTS_AUTO_WRITE_INVOICE(Step1)와
//   SL_PARTS_AUTO_WRITE_DELV(Step2) 중 **둘 다** !== 'true'일 때만 403 GATE_OFF(기본 미설정=OFF).
//   어느 한쪽이라도 ON이면 통과시키고, 실제 스텝별 판정은 runInvoiceStep(lib/slPartsAutoRun.mjs)
//   내부에서 수주 단위로 다시 이뤄진다(부분 개방 지원 — 예: DELV만 ON이면 resume 대상 수주의
//   Step2만 진행되고 신규 Step1은 전부 'S' 스킵된다).
//   ⚠ 엔진 게이트 INVOICE_WRITE_ENABLED(ksXmlWrite.mjs)는 /sl-invoice용으로 이미 운영 개방
//   상태(2026-07-20)라 방어층으로 세지 않는다 — 이 라우트의 실방어는 아래 게이트다(플랜 Task5).
// 실방어 3중 = 버튼 disabled(UI, Task6) + 이 API의 403 GATE_OFF(양쪽 다 OFF일 때) + 이력 0행
//   (양쪽 다 OFF면 runInvoiceStep 자체가 호출되지 않으므로 EVDM_TSLPartsAutoRun*에 아무 행도
//   안 생긴다 — 게이트 체크가 세션/본문 파싱보다 먼저라 DB 접촉 자체가 없다).
// 선례 계약(순서: POST→sameOrigin→게이트→세션→body): pages/api/bom-hub-prep/save-item.ts
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { requireSession } from '../../../lib/erp/reqSession.mjs';
// @ts-ignore
import { sameOrigin } from '../../../lib/erp/guard.mjs';
// @ts-ignore
import { runInvoiceStep, isPartsAutoInvoiceWriteEnabled, isPartsAutoDelvWriteEnabled } from '../../../lib/slPartsAutoRun.mjs';

type Ok = { ok: true; data: { runSeq: number; results: any[] } };
type Err = { ok: false; error: string; code: string };

const MAX_ORDERS = 50;
// [Phase 2 최종 리뷰 지적 Important] targets.ts의 MAX_MONTHS(36)와 동일값 — UI 조회창의 상한을
// 그대로 재조회 상한으로도 쓴다(진실 공급원 드리프트 방지). months 미지정 시 이 값이 그대로
// runInvoiceStep의 기본값(36)과 일치해 "UI 조회창 ≤ 재조회창"이 항상 보장된다.
const MAX_MONTHS = 36;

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
  // 게이트 최우선(세션/본문 파싱보다 먼저) — [Phase 3 Task 4] 두 게이트 다 OFF일 때만 403.
  // 어느 한쪽이라도 'true'면 통과 — 실제 스텝별(Step1/Step2) 판정은 runInvoiceStep이 수주 단위로 한다.
  if (!isPartsAutoInvoiceWriteEnabled() && !isPartsAutoDelvWriteEnabled()) {
    return res.status(403).json({
      ok: false,
      error: '쓰기 경로가 비활성화되어 있습니다 (SL_PARTS_AUTO_WRITE_INVOICE / SL_PARTS_AUTO_WRITE_DELV)',
      code: 'GATE_OFF',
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

  // [Phase 2 최종 리뷰 지적 Important] months(재조회 시간창) — 선택 파라미터. 지정 시 targets.ts와
  // 동일 범위(1~36)로 검증한다. 미지정이면 runInvoiceStep의 기본값(36 = MAX_MONTHS)이 적용되어
  // UI가 어떤 months로 조회했든(≤36) 재조회창이 항상 이를 포함한다 — "UI 조회창 ≤ 재조회창" 보장.
  const rawMonths = body.months;
  let months: number | undefined;
  if (rawMonths !== undefined) {
    const n = Number(rawMonths);
    if (!Number.isInteger(n) || n < 1 || n > MAX_MONTHS) {
      return res.status(400).json({
        ok: false, error: `months는 1~${MAX_MONTHS} 정수여야 합니다`, code: 'BAD_PARAM',
      });
    }
    months = n;
  }

  try {
    const pool = await getPool();
    const out = await runInvoiceStep(
      pool, uniqueOrderSeqs, sess.userSeq, months !== undefined ? { months } : undefined,
    );
    return res.status(200).json({ ok: true, data: { runSeq: out.runSeq, results: out.results } });
  } catch (e: any) {
    console.error('[sl-parts-auto/run]', e);
    return res.status(500).json({ ok: false, error: '일괄 진행 실행 실패', code: 'DB_ERROR' });
  }
}
