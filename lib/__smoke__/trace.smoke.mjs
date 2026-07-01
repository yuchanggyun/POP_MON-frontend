// trace 스모크: 공정별 소스 분기 검증. READ-ONLY.
//  - 가공(256): WO 행(kind='wo') + PlanNo + 외주처 존재.
//  - 열처리(257): 외주창고 실재고 품목 행(kind='warehouse') + 품번/창고 존재.
// 실행: cd frontend && node lib/__smoke__/trace.smoke.mjs
import { getPool } from '../db.mjs';
import { queryTrace, queryMatrix } from '../breakerInventory.mjs';

function pickCell(cells, proc) {
  return [...cells].filter((c) => c.proc === proc && c.pendingQty > 0)
    .sort((a, b) => b.pendingQty - a.pendingQty)[0];
}

async function main() {
  const pool = await getPool();
  const { cells } = await queryMatrix(pool, { companySeq: 1, factUnit: 0 });
  const fail = [];

  // ── 가공(256) WO 드릴다운 ─────────────────────────────────
  const gCell = pickCell(cells, 256) || { model: 'EHB13', part: '백헤드' };
  const gTarget = { companySeq: 1, model: gCell.model, part: gCell.part, proc: 256 };
  const gRes = await queryTrace(pool, gTarget);
  console.log('가공 target =', JSON.stringify(gTarget), '→ rows =', gRes.rows.length);
  gRes.rows.slice(0, 3).forEach((r) => {
    console.log(`  [WO] plan=${r.prodPlanNo} | ${r.itemNo} | 외주처=${r.workCenterName || '(없음)'} | 지시=${r.orderQty} 입고=${r.goodInQty} 진행대기=${r.pendingQty}`);
  });
  if (gRes.rows.length <= 0) fail.push('가공 rows must be > 0');
  if (!gRes.rows.every((r) => r.kind === 'wo')) fail.push('가공 rows must be kind=wo');
  if (!gRes.rows.some((r) => r.prodPlanNo && String(r.prodPlanNo).trim())) fail.push('가공 rows: no ProdPlanNo');

  // ── 열처리(257) 창고재고 드릴다운 ─────────────────────────
  const hCell = pickCell(cells, 257);
  if (!hCell) {
    fail.push('no 열처리 cell with pendingQty>0 to drill');
  } else {
    const hTarget = { companySeq: 1, model: hCell.model, part: hCell.part, proc: 257 };
    const hRes = await queryTrace(pool, hTarget);
    console.log('열처리 target =', JSON.stringify(hTarget), '→ rows =', hRes.rows.length);
    hRes.rows.slice(0, 3).forEach((r) => {
      console.log(`  [WH] ${r.itemNo} ${r.itemName} | 규격=${r.spec || '-'} | 수량=${r.qty} | 창고=${r.whName || '-'}`);
    });
    if (hRes.rows.length <= 0) fail.push('열처리 rows must be > 0');
    if (!hRes.rows.every((r) => r.kind === 'warehouse')) fail.push('열처리 rows must be kind=warehouse');
    if (!hRes.rows.some((r) => r.itemNo && String(r.itemNo).trim())) fail.push('열처리 rows: no itemNo');
    if (!hRes.rows.some((r) => r.whName && String(r.whName).trim())) fail.push('열처리 rows: no 창고(whName)');
  }

  if (fail.length) {
    console.error('[FAIL] trace smoke:', fail.join('; '));
    process.exit(1);
  }
  console.log('[PASS] trace smoke — 가공(WO) + 열처리(창고재고) 분기 정상');
  process.exit(0);
}

main().catch((e) => {
  console.error('[FAIL] trace smoke error:', e && e.message ? e.message : e);
  process.exit(1);
});
