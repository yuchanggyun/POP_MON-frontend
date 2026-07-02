// 기종/리비전/정합성 스모크: queryMatrix(.206) 실행 후 (2026-07-01 재설계 기준)
//  (1) 공정 totals = 생산계획 기준(가공~6198/열처리~1964/연삭~5619), 완성재고 ~1708(창고, UNCHANGED),
//  (2) 리비전 분리: 셀은 (연삭품번 리비전 wanNo|proc)로 유일 — 같은 model|part|proc라도 리비전별 별도 셀 허용,
//  (3) cell == Σ(byPlan 진행대기) 정합성 = 0 mismatch,
//  (4) 비음수 + 미상/기종 리포트.
// READ-ONLY. 실행: cd frontend && node lib/__smoke__/bom_kijong.smoke.mjs
import { getPool } from '../db.mjs';
import { queryMatrix, queryTrace } from '../breakerInventory.mjs';

async function main() {
  const pool = await getPool();
  const { cells, summary, completed, completedSummary, reconciliation, revisionSeparation, negativeReport } =
    await queryMatrix(pool, { companySeq: 1, factUnit: 0 });

  // --- 공정 totals ---
  console.log('--- 공정별 진행대기수량 총합 (생산계획 기준) ---');
  const byProc = {};
  for (const s of summary) { byProc[s.procName] = s.pendingQty; console.log(`  ${s.procName}\t= ${s.pendingQty}`); }
  const compTotal = completed.reduce((a, c) => a + c.completedQty, 0);
  console.log(`  완성재고\t= ${compTotal}  (summary=${completedSummary.pendingQty})`);

  // --- 기대 totals (생산계획 재설계 확정값, live NOLOCK drift 허용) ---
  const EXPECT = { '가공': 6198, '열처리': 1964, '연삭': 5619, '완성재고': 1708 };
  const TOL = 0.05; // 5% drift 허용(라이브 NOLOCK, 진행중 계획 변동)
  const fail = [];
  const chk = (name, got, exp) => {
    if (got == null) { fail.push(`${name} total missing`); return; }
    const drift = exp === 0 ? Math.abs(got) : Math.abs(got - exp) / exp;
    const ok = drift <= TOL;
    console.log(`  [${ok ? 'OK' : 'DRIFT'}] ${name}: got=${got} exp≈${exp} drift=${(drift * 100).toFixed(2)}%`);
    if (!ok) fail.push(`${name} total ${got} != ~${exp} (drift ${(drift * 100).toFixed(1)}%)`);
  };
  console.log('--- totals check (생산계획 기준) ---');
  chk('가공', byProc['가공'], EXPECT['가공']);
  chk('열처리', byProc['열처리'], EXPECT['열처리']);
  chk('연삭', byProc['연삭'], EXPECT['연삭']);
  chk('완성재고', compTotal, EXPECT['완성재고']);

  // --- 비음수 ---
  const neg = cells.filter((c) => c.pendingQty < 0).length + completed.filter((c) => c.completedQty < 0).length;
  if (neg > 0) fail.push(`${neg} negative qty cells`);
  console.log(`  negative cells = ${neg}`);
  console.log(`  per-PlanNo floored negatives: 가공 ${negativeReport.가공.count}(${negativeReport.가공.mag}) 열처리 ${negativeReport.열처리.count}(${negativeReport.열처리.mag}) 연삭 ${negativeReport.연삭.count}(${negativeReport.연삭.mag})`);

  // --- 리비전 분리: 셀은 (wanNo|proc)로 유일. base-collapse 없음(distinctWanNo > distinctBase 가능). ---
  const cellKeys = new Set(); let dupCells = 0;
  for (const c of cells) { const k = `${c.wanNo}|${c.proc}`; if (cellKeys.has(k)) dupCells++; cellKeys.add(k); }
  console.log(`  duplicate (wanNo|proc) cells = ${dupCells}`);
  if (dupCells > 0) fail.push(`${dupCells} duplicate (wanNo|proc) cells`);
  console.log(`  revisionSeparation: distinctWanNo=${revisionSeparation.distinctWanNo} distinctBase=${revisionSeparation.distinctBase}`);
  if (revisionSeparation.distinctWanNo < revisionSeparation.distinctBase) fail.push('revision collapse detected (distinctWanNo < distinctBase)');

  // --- cell == Σ(byPlan) 정합성 (드릴다운 소스) = 0 mismatch ---
  console.log(`  reconciliation: totalCells=${reconciliation.totalCells} mismatchCells=${reconciliation.mismatchCells}`);
  if (reconciliation.mismatchCells > 0) fail.push(`${reconciliation.mismatchCells} cell!=Σ(drilldown) mismatches`);

  // --- 미상 리포트 + distinct 기종 ---
  const models = new Set([...cells, ...completed].map((c) => c.model));
  const misangCells = cells.filter((c) => c.model === '미상');
  const misangQty = misangCells.reduce((a, c) => a + c.pendingQty, 0);
  console.log('--- 기종 리포트 ---');
  console.log(`  distinct 기종(전체, 미상 포함) = ${models.size}`);
  console.log(`  미상 셀: matrix=${misangCells.length}(qty ${misangQty})`);

  // --- 완성 drilldown 계약 확인 ---
  const sampleComp = completed.find((c) => c.completedQty > 0);
  if (sampleComp) {
    const tr = await queryTrace(pool, { companySeq: 1, model: sampleComp.model, wanNo: sampleComp.wanNo, part: '', proc: '완성' });
    console.log(`  완성 drilldown [${sampleComp.model}|${sampleComp.wanNo}] rows=${tr.rows.length}`);
    if (tr.rows.length === 0) fail.push('완성 drilldown returned 0 rows for a nonzero cell');
  }

  if (fail.length) { console.error('[FAIL] bom_kijong smoke:', fail.join('; ')); process.exit(1); }
  console.log('[PASS] bom_kijong smoke — 생산계획 totals, 리비전 분리, cell==Σ 정합성, 완성 drilldown ok');
  process.exit(0);
}

main().catch((e) => { console.error('[FAIL] bom_kijong smoke error:', e && e.message ? e.message : e); process.exit(1); });
