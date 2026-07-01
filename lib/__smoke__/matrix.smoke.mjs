// matrix 스모크: .206 queryMatrix 호출. cells>0, 모든 pendingQty>=0,
// 공정별 요약에 가공/열처리/연삭 존재. READ-ONLY.
// 실행: cd frontend && node lib/__smoke__/matrix.smoke.mjs
import { getPool } from '../db.mjs';
import { queryMatrix } from '../breakerInventory.mjs';

async function main() {
  const pool = await getPool();
  const { cells, summary } = await queryMatrix(pool, { companySeq: 1, factUnit: 0 });

  console.log('cells =', cells.length);

  const negatives = cells.filter((c) => c.pendingQty < 0);
  console.log('negative cells =', negatives.length);

  console.log('--- summary (공정별 진행대기수량 총합) ---');
  for (const s of summary) {
    console.log(`proc=${s.proc} ${s.procName}\t진행대기수량=${s.pendingQty}`);
  }

  const totPending = summary.reduce((a, s) => a + s.pendingQty, 0);
  console.log(`--- 합계 진행대기수량=${totPending} ---`);

  // 표본 셀 몇 개
  console.log('--- sample cells (top 5 by pendingQty) ---');
  [...cells].sort((a, b) => b.pendingQty - a.pendingQty).slice(0, 5).forEach((c) => {
    console.log(`  ${c.model} | ${c.part} | ${c.procName} | 진행대기수량=${c.pendingQty}`);
  });

  const procNames = new Set(summary.map((s) => s.procName));
  const fail = [];
  if (cells.length <= 0) fail.push('cells must be > 0');
  if (negatives.length > 0) fail.push('found negative pendingQty cells');
  for (const need of ['가공', '열처리', '연삭']) {
    if (!procNames.has(need)) fail.push(`summary missing proc ${need}`);
  }

  if (fail.length) {
    console.error('[FAIL] matrix smoke:', fail.join('; '));
    process.exit(1);
  }
  console.log('[PASS] matrix smoke — cells>0, 비음수, 공정 요약 완비');
  process.exit(0);
}

main().catch((e) => {
  console.error('[FAIL] matrix smoke error:', e && e.message ? e.message : e);
  process.exit(1);
});
