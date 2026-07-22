// 라이브 NET-ZERO 스모크 — 수동: cd frontend && node lib/__smoke__/slPartsAutoLog.smoke.mjs
// 실행이력 2테이블(EVDM_TSLPartsAutoRun/RunItem, DDL 운영 .206 실행 완료)에 실기록 1회.
// createRun → logStep(O/F/S/R 4상태) → closeRun → SELECT 확인 → 방금 만든 RunSeq 범위만 DELETE → 잔재 0 확인.
// ⚠ 운영 .206이다. DELETE는 반드시 이 스모크가 방금 만든 RunSeq로 한정한다(남의 이력 절대 미접촉).
import { getPool, sql } from '../db.mjs';
import { createRun, logStep, closeRun } from '../slPartsAutoLog.mjs';

const pool = await getPool();
const TEST_USER = 603; // specPrepWrite.smoke.mjs 선례와 동일 테스트 사용자 시드값

let runSeq;
try {
  // [1] createRun — 헤더 1건, 카운트 0 초기화
  runSeq = await createRun(pool, { userSeq: TEST_USER, targetCnt: 4 });
  console.log('[1] createRun runSeq =', runSeq);
  if (!Number.isInteger(runSeq) || runSeq <= 0) throw new Error('runSeq 채번 실패');

  // [2] logStep — O/F/S/R 4상태 각 1건 (orderSeq는 실존 여부 무관, 이력 테이블은 FK 없음)
  await logStep(pool, {
    runSeq, orderSeq: 900001, step: 1, status: 'O',
    invoiceSeq: 111111, invoiceNo: 'SMOKE-INV-001',
  });
  console.log('[2-1] logStep O 완료 (orderSeq=900001, invoiceSeq=111111)');

  await logStep(pool, {
    runSeq, orderSeq: 900002, step: 1, status: 'F',
    errMsg: 'SMOKE 테스트 실패 사유' + 'x'.repeat(1200), // 1000자 절단 실측 겸용
  });
  console.log('[2-2] logStep F 완료 (orderSeq=900002, errMsg 1200자 입력 → 1000자 절단 기대)');

  await logStep(pool, {
    runSeq, orderSeq: 900003, step: 1, status: 'S',
    errMsg: 'SMOKE 재판정 탈락(SKIP)',
  });
  console.log('[2-3] logStep S 완료 (orderSeq=900003)');

  await logStep(pool, {
    runSeq, orderSeq: 900004, step: 1, status: 'R',
    invoiceSeq: 222222, invoiceNo: 'SMOKE-INV-EXIST',
    errMsg: 'SMOKE 기존문서 감지(RESUME)',
  });
  console.log('[2-4] logStep R 완료 (orderSeq=900004, invoiceSeq=222222)');

  // [3] closeRun — 헤더 카운트 마감 (O=1, F=1, S=1, R=1 중 R은 통상 SkipCnt에 안 잡히므로 여기선 임의로 1/1/1 집계 예시)
  await closeRun(pool, { runSeq, okCnt: 1, failCnt: 1, skipCnt: 1 });
  console.log('[3] closeRun 완료 (okCnt=1, failCnt=1, skipCnt=1)');

  // [4] SELECT — 방금 기록한 행 원문 확인
  const header = (await pool.request().input('r', sql.Int, runSeq)
    .query('SELECT * FROM EVDM_TSLPartsAutoRun WHERE RunSeq=@r')).recordset;
  console.log('[4-1] 헤더 SELECT:', JSON.stringify(header, null, 2));
  if (header.length !== 1) throw new Error(`헤더 1건 기대, 실제 ${header.length}건`);
  if (header[0].OkCnt !== 1 || header[0].FailCnt !== 1 || header[0].SkipCnt !== 1) {
    throw new Error('closeRun 카운트 반영 불일치');
  }

  const items = (await pool.request().input('r', sql.Int, runSeq)
    .query('SELECT * FROM EVDM_TSLPartsAutoRunItem WHERE RunSeq=@r ORDER BY RunItemSeq')).recordset;
  console.log('[4-2] 아이템 SELECT (', items.length, '행):', JSON.stringify(items, null, 2));
  if (items.length !== 4) throw new Error(`아이템 4건 기대, 실제 ${items.length}건`);
  const statuses = items.map((i) => i.Status.trim()).sort();
  if (statuses.join(',') !== 'F,O,R,S') throw new Error(`상태 4종 기대(O/F/S/R), 실제 ${statuses.join(',')}`);
  const failRow = items.find((i) => i.Status.trim() === 'F');
  if (!failRow || failRow.ErrMsg.length !== 1000) {
    throw new Error(`ErrMsg 1000자 절단 실패 (실제 길이 ${failRow?.ErrMsg?.length})`);
  }
  console.log('[4-3] ErrMsg 절단 확인: 입력 1200+자 → 저장', failRow.ErrMsg.length, '자 (기대 1000)');
} finally {
  // [5] NET-ZERO 복원 — 방금 만든 RunSeq 범위만 DELETE (남의 이력 미접촉)
  if (runSeq) {
    await pool.request().input('r', sql.Int, runSeq)
      .query('DELETE FROM EVDM_TSLPartsAutoRunItem WHERE RunSeq=@r; DELETE FROM EVDM_TSLPartsAutoRun WHERE RunSeq=@r;');
    console.log('[5] DELETE 실행 (RunSeq=' + runSeq + ' 범위 한정)');
  }
}

// [6] 잔재 0 확인
const postHeader = (await pool.request().input('r', sql.Int, runSeq)
  .query('SELECT COUNT(*) n FROM EVDM_TSLPartsAutoRun WHERE RunSeq=@r')).recordset[0].n;
const postItems = (await pool.request().input('r', sql.Int, runSeq)
  .query('SELECT COUNT(*) n FROM EVDM_TSLPartsAutoRunItem WHERE RunSeq=@r')).recordset[0].n;
console.log('[6] 삭제 후 잔재: 헤더=', postHeader, '(기대0) 아이템=', postItems, '(기대0)');
if (postHeader !== 0 || postItems !== 0) throw new Error('NET-ZERO 복원 실패 — 잔재 존재');

await pool.close();
console.log('\n[smoke ok] NET-ZERO — runSeq=' + runSeq + ' 완전 삭제 확인');
