// POST /api/sl-parts-auto/run — 부품판매 자동 파이프라인 [일괄 진행] 실행(명세서 Step1 + 출고확정
//   Step2 + [Phase 4 Task 4] 세금계산서 Step3).
// 게이트: [Phase 3 Task 4] 단계별 독립 게이트로 확장, [Phase 4 Task 4] 3종으로 재확장 —
//   SL_PARTS_AUTO_WRITE_INVOICE(Step1)/SL_PARTS_AUTO_WRITE_DELV(Step2)/SL_PARTS_AUTO_WRITE_BILL(Step3)
//   **3종 전부** !== 'true'일 때만 403 GATE_OFF(기본 미설정=OFF). 어느 하나라도 ON이면 통과시키고,
//   실제 스텝별 판정은 runInvoiceStep(lib/slPartsAutoRun.mjs) 내부에서 수주 단위로 다시 이뤄진다
//   (부분 개방 지원 — 예: BILL만 ON이면 Step3 resume 대상 수주의 Step3만 진행되고 신규 Step1/Step2는
//   전부 'S' 스킵된다).
//   ⚠ 엔진 게이트 INVOICE_WRITE_ENABLED(ksXmlWrite.mjs)는 /sl-invoice용으로 이미 운영 개방
//   상태(2026-07-20)라 방어층으로 세지 않는다 — 이 라우트의 실방어는 아래 게이트다(플랜 Task5).
// 실방어 3중 = 버튼 disabled(UI, Task6) + 이 API의 403 GATE_OFF(3종 다 OFF일 때) + 이력 0행
//   (3종 다 OFF면 runInvoiceStep 자체가 호출되지 않으므로 EVDM_TSLPartsAutoRun*에 아무 행도
//   안 생긴다 — 게이트 체크가 세션/본문 파싱보다 먼저라 DB 접촉 자체가 없다).
// 선례 계약(순서: POST→sameOrigin→게이트→세션→body): pages/api/bom-hub-prep/save-item.ts
// [Phase 3 최종리뷰 Important I-1] 동시 실행 가드 — 게이트/세션/body 검증을 모두 통과한 뒤,
//   실제 실행(getPool/runInvoiceStep) 직전에 모듈 스코프 in-flight 락을 건다. 이미 실행
//   중이면 409 BUSY로 즉시 응답(락 획득도 하지 않는다) — 동시 2요청이 같은 대상을 실행해
//   명세서 2건(서로 다른 InvoiceSeq)이 생성되고 재고가 이중 차감되는 사고를 막는다.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { requireSession } from '../../../lib/erp/reqSession.mjs';
// @ts-ignore
import { sameOrigin } from '../../../lib/erp/guard.mjs';
// @ts-ignore
import {
  runInvoiceStep, isPartsAutoInvoiceWriteEnabled, isPartsAutoDelvWriteEnabled, isPartsAutoBillWriteEnabled,
  tryAcquireRunLock, releaseRunLock,
} from '../../../lib/slPartsAutoRun.mjs';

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
  // 게이트 최우선(세션/본문 파싱보다 먼저) — [Phase 4 Task 4] 3종 게이트 다 OFF일 때만 403.
  // 어느 하나라도 'true'면 통과 — 실제 스텝별(Step1/Step2/Step3) 판정은 runInvoiceStep이 수주 단위로 한다.
  if (!isPartsAutoInvoiceWriteEnabled() && !isPartsAutoDelvWriteEnabled() && !isPartsAutoBillWriteEnabled()) {
    return res.status(403).json({
      ok: false,
      error: '쓰기 경로가 비활성화되어 있습니다 (SL_PARTS_AUTO_WRITE_INVOICE / SL_PARTS_AUTO_WRITE_DELV / SL_PARTS_AUTO_WRITE_BILL)',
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

  // [Phase 3 최종리뷰 Important I-1] 동시 실행 가드 — 두 요청이 동시에 같은 대상을 실행하면
  // 서로 다른 InvoiceSeq로 거래명세서 2건이 생성되어 재고가 이중 차감될 위험이 있다. 모듈
  // 스코프 in-flight 락(lib/slPartsAutoRun.mjs `tryAcquireRunLock`/`releaseRunLock`)으로
  // 막는다 — Next.js가 단일 프로세스로 이 API를 서빙하는 구조에서 유효하다. 락은 runInvoiceStep
  // 자신이 아니라 이 API 레이어에서만 건다(스모크/하네스 경로는 runInvoiceStep을 직접 호출해
  // 이 락을 거치지 않는다 — 그쪽은 이미 절차상 단일 실행이 통제되므로 영향 없음).
  if (!tryAcquireRunLock()) {
    return res.status(409).json({
      ok: false,
      error: '다른 일괄 진행이 실행 중입니다',
      code: 'BUSY',
    });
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
  } finally {
    releaseRunLock();
  }
}
