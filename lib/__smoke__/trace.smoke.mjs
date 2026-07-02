// trace 스모크: 셀 드릴다운 = 생산계획 추적, cell == Σ(drilldown 진행대기). READ-ONLY.
//  - 가공(256)/열처리(257)/연삭(258): 생산계획번호 단위 행(kind='plan') + 외주처 + 이전/이공정입고 + 진행대기.
//  - 완성(완성재고): 외주창고 실재고 품목 행(kind='warehouse').
//  - 핵심 불변식: 각 셀의 진행대기 == 그 셀 드릴다운 행들의 진행대기 합계.
// 실행: cd frontend && node lib/__smoke__/trace.smoke.mjs
import { getPool } from '../db.mjs';
import { queryTrace, queryMatrix, COMPLETED_PROC } from '../breakerInventory.mjs';

function pickCell(cells, proc) {
  return [...cells].filter((c) => c.proc === proc && c.pendingQty > 0)
    .sort((a, b) => b.pendingQty - a.pendingQty)[0];
}

async function main() {
  const pool = await getPool();
  const { cells, completed } = await queryMatrix(pool, { companySeq: 1, factUnit: 0 });
  const fail = [];

  // ── 가공/열처리/연삭 드릴다운 = 생산계획 추적 + cell==Σ 정합성 ──────────────
  for (const proc of [256, 257, 258]) {
    const cell = pickCell(cells, proc);
    if (!cell) { fail.push(`no ${proc} cell with pendingQty>0 to drill`); continue; }
    const target = { companySeq: 1, model: cell.model, wanNo: cell.wanNo, part: '', proc };
    const res = await queryTrace(pool, target);
    const sum = res.rows.reduce((a, r) => a + Number(r.pendingQty || 0), 0);
    console.log(`${proc} target =`, JSON.stringify({ model: cell.model, wanNo: cell.wanNo, proc }), `→ rows = ${res.rows.length}, cell=${cell.pendingQty}, Σ=${sum}`);
    res.rows.slice(0, 3).forEach((r) => {
      console.log(`  [PLAN] plan=${r.prodPlanNo} | ${r.itemNo} | 외주처=${r.vendorName || '(없음)'} | 이전입고=${r.prevIn} 이공정입고=${r.thisIn} 진행대기=${r.pendingQty} 단가=${r.unitPrice ?? '-'}`);
    });
    if (res.rows.length <= 0) fail.push(`${proc} rows must be > 0`);
    if (!res.rows.every((r) => r.kind === 'plan')) fail.push(`${proc} rows must be kind=plan`);
    if (!res.rows.some((r) => r.prodPlanNo && String(r.prodPlanNo).trim())) fail.push(`${proc} rows: no ProdPlanNo`);
    if (res.rows.some((r) => Number(r.pendingQty) < 0)) fail.push(`${proc} rows: negative pendingQty`);
    // 정합성: cell == Σ(drilldown)
    if (Math.abs(sum - cell.pendingQty) > 1e-6) fail.push(`${proc} RECONCILE FAIL: cell=${cell.pendingQty} Σ=${sum}`);
  }

  // ── 완성재고 드릴다운 = 창고 실재고 ─────────────────────────
  const compCell = completed.find((c) => c.completedQty > 0);
  if (compCell) {
    const cTarget = { companySeq: 1, model: compCell.model, wanNo: compCell.wanNo, part: '', proc: COMPLETED_PROC };
    const cRes = await queryTrace(pool, cTarget);
    console.log('완성 target =', JSON.stringify({ model: compCell.model, wanNo: compCell.wanNo }), '→ rows =', cRes.rows.length);
    if (!cRes.rows.every((r) => r.kind === 'warehouse')) fail.push('완성 rows must be kind=warehouse');
    if (!cRes.rows.some((r) => r.whName && String(r.whName).trim())) fail.push('완성 rows: no 창고(whName)');
  }

  if (fail.length) {
    console.error('[FAIL] trace smoke:', fail.join('; '));
    process.exit(1);
  }
  console.log('[PASS] trace smoke — 생산계획 드릴다운 + cell==Σ 정합성 + 완성(창고) 분기 정상');
  process.exit(0);
}

main().catch((e) => {
  console.error('[FAIL] trace smoke error:', e && e.message ? e.message : e);
  process.exit(1);
});
