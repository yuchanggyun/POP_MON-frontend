// frontend/lib/__smoke__/slCredit.smoke.mjs
// 실행: node lib/__smoke__/slCredit.smoke.mjs — .206 READ-ONLY 라이브 스모크
import { getPool } from '../db.mjs';
import { getCreditList, getCreditDetail, simulateOrder } from '../slCredit.mjs';

const pool = await getPool();

const list = await getCreditList(pool, {});
console.log('[list] settings:', list.settings);
console.log('[list] rows:', list.rows.length, '초과:', list.rows.filter((r) => r.isOver).length,
  '통제제외:', list.rows.filter((r) => r.isExempt).length);
console.log('[list] 표본:', list.rows.slice(0, 3));

const target = list.rows.find((r) => !r.isExempt) ?? list.rows[0];
const det = await getCreditDetail(pool, { custSeq: target.custSeq, currSeq: target.currSeq });
console.log('[detail] header:', det.header);
console.log('[detail] arMonthly:', det.arMonthly.length, 'notes:', det.notes.length,
  'orders:', det.orders.length, 'invoices:', det.invoices.length, 'spec:', det.specCredits.length);

const bu = det.orders[0]?.BizUnit ?? 1;
const sim = await simulateOrder(pool, {
  custSeq: target.custSeq, currSeq: target.currSeq, bizUnit: bu, amt: 1000000,
});
console.log('[simulate]', sim.isOverCredit, sim.procType);

// 목록↔상세 자기일치: 상세 분해 합 == 목록 사용액 (전 사업부문, 같은 기준일)
const usedFromDetail =
  det.arMonthly.reduce((s, m) => s + Number(m.Amt), 0)
  + (target.isIncludeNote ? det.notes.reduce((s, n) => s + Number(n.Amt), 0) : 0)
  + det.orders.reduce((s, o) => s + o.Remain, 0)
  + det.invoices.reduce((s, v) => s + v.Remain, 0);
const diff = Math.abs(usedFromDetail - target.used);
console.log('[자기일치] detail합 vs list 사용액 diff =', diff);
if (diff > 0.01) { console.error('SELF-CONSISTENCY FAIL'); process.exit(1); }

console.log('SMOKE PASS');
await pool.close();
