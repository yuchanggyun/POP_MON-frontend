// BOM 기종 검증 스모크: queryMatrix(.206) 실행 후
//  (1) 공정 totals(가공/열처리/연삭) + 완성재고 UNCHANGED (기종 regrouping은 행 재분배만),
//  (2) 기종 중복 없음(각 model|part|proc 셀 유일),
//  (3) 미상 셀 수 리포트 + distinct 기종 수.
// READ-ONLY. 실행: cd frontend && node lib/__smoke__/bom_kijong.smoke.mjs
import { getPool } from '../db.mjs';
import { queryMatrix, queryTrace } from '../breakerInventory.mjs';

async function main() {
  const pool = await getPool();
  const { cells, summary, completed, completedSummary } = await queryMatrix(pool, { companySeq: 1, factUnit: 0 });

  // --- 공정 totals ---
  console.log('--- 공정별 진행대기수량 총합 ---');
  const byProc = {};
  for (const s of summary) { byProc[s.procName] = s.pendingQty; console.log(`  ${s.procName}\t= ${s.pendingQty}`); }
  const compTotal = completed.reduce((a, c) => a + c.completedQty, 0);
  console.log(`  완성재고\t= ${compTotal}  (summary=${completedSummary.pendingQty})`);

  // --- 기대 totals (기종 regrouping 전 확정값, live NOLOCK drift 허용) ---
  const EXPECT = { '가공': 5096, '열처리': 1094, '연삭': 2444, '완성재고': 1708 };
  const TOL = 0.02; // 2% drift 허용(라이브 NOLOCK)
  const fail = [];
  const chk = (name, got, exp) => {
    if (got == null) { fail.push(`${name} total missing`); return; }
    const drift = exp === 0 ? Math.abs(got) : Math.abs(got - exp) / exp;
    const ok = drift <= TOL;
    console.log(`  [${ok ? 'OK' : 'DRIFT'}] ${name}: got=${got} exp≈${exp} drift=${(drift*100).toFixed(2)}%`);
    if (!ok) fail.push(`${name} total ${got} != ~${exp} (drift ${(drift*100).toFixed(1)}%)`);
  };
  console.log('--- totals UNCHANGED check ---');
  chk('가공', byProc['가공'], EXPECT['가공']);
  chk('열처리', byProc['열처리'], EXPECT['열처리']);
  chk('연삭', byProc['연삭'], EXPECT['연삭']);
  chk('완성재고', compTotal, EXPECT['완성재고']);

  // --- 비음수 ---
  const neg = cells.filter((c) => c.pendingQty < 0).length + completed.filter((c) => c.completedQty < 0).length;
  if (neg > 0) fail.push(`${neg} negative qty cells`);
  console.log(`  negative cells = ${neg}`);

  // --- 기종 중복 없음: (model|part|proc) 유일 & (model|part) 완성 유일 ---
  const cellKeys = new Set(); let dupCells = 0;
  for (const c of cells) { const k = `${c.model}|${c.part}|${c.proc}`; if (cellKeys.has(k)) dupCells++; cellKeys.add(k); }
  const compKeys = new Set(); let dupComp = 0;
  for (const c of completed) { const k = `${c.model}|${c.part}`; if (compKeys.has(k)) dupComp++; compKeys.add(k); }
  console.log(`  duplicate matrix cells = ${dupCells}, duplicate completed cells = ${dupComp}`);
  if (dupCells > 0) fail.push(`${dupCells} duplicate matrix cells`);
  if (dupComp > 0) fail.push(`${dupComp} duplicate completed cells`);

  // --- 미상 리포트 + distinct 기종 ---
  const models = new Set([...cells, ...completed].map((c) => c.model));
  const misangCells = cells.filter((c) => c.model === '미상');
  const misangComp = completed.filter((c) => c.model === '미상');
  const misangQty = misangCells.reduce((a, c) => a + c.pendingQty, 0);
  console.log('--- 기종 리포트 ---');
  console.log(`  distinct 기종(전체, 미상 포함) = ${models.size}`);
  console.log(`  미상 셀: matrix=${misangCells.length}(qty ${misangQty}) completed=${misangComp.length}`);

  // --- 완성 drilldown 200 계약 확인(1행 이상 반환 가능) ---
  const sampleComp = completed.find((c) => c.completedQty > 0);
  if (sampleComp) {
    const tr = await queryTrace(pool, { companySeq: 1, model: sampleComp.model, part: sampleComp.part, proc: '완성' });
    console.log(`  완성 drilldown [${sampleComp.model}|${sampleComp.part}] rows=${tr.rows.length}`);
    if (tr.rows.length === 0) fail.push('완성 drilldown returned 0 rows for a nonzero cell');
  }

  if (fail.length) { console.error('[FAIL] bom_kijong smoke:', fail.join('; ')); process.exit(1); }
  console.log('[PASS] bom_kijong smoke — totals unchanged, no dup, 완성 drilldown ok');
  process.exit(0);
}

main().catch((e) => { console.error('[FAIL] bom_kijong smoke error:', e && e.message ? e.message : e); process.exit(1); });
