// frontend/lib/__smoke__/slCredit.equiv.mjs
// 동등성 게이트: 전 (거래처×통화×사업부문) 튜플 경계 이분 검증. 실행: node lib/__smoke__/slCredit.equiv.mjs
// PASS 기준: 검증 대상 전건 OK (한도+특별=0 제외 — SP가 체크를 건너뜀)
import { getPool } from '../db.mjs';
import { getCreditList, getCreditDetail, simulateOrder } from '../slCredit.mjs';

const EPS = 0.01;
const pool = await getPool();
const { rows } = await getCreditList(pool, {});
const targets = rows.filter((r) => !r.isExempt);
console.log(`대상 ${targets.length}건 (통제제외 ${rows.length - targets.length}건 스킵)`);

let ok = 0, fail = 0, tuples = 0;
const t0 = Date.now();
const failures = [];
for (const t of targets) {
  // 사업부문 열거: 이 거래처의 유효기간 내 수주·명세서에 등장하는 BizUnit + 대표 1(수주 없음 대비)
  const det = await getCreditDetail(pool, { custSeq: t.custSeq, currSeq: t.currSeq });
  const bus = [...new Set([...det.orders, ...det.invoices].map((x) => x.BizUnit))];
  if (bus.length === 0) bus.push(1);

  for (const bu of bus) {
    const d = await getCreditDetail(pool, { custSeq: t.custSeq, currSeq: t.currSeq, bizUnit: bu });
    const used =
      d.arMonthly.reduce((s, m) => s + Number(m.Amt), 0)
      + (t.isIncludeNote ? d.notes.reduce((s, n) => s + Number(n.Amt), 0) : 0)
      + d.orders.reduce((s, o) => s + o.Remain, 0)
      + d.invoices.reduce((s, v) => s + v.Remain, 0);
    const remain = t.limit - used;

    let pass;
    if (remain < 0) {
      // 이미 초과: Amt=0으로도 초과여야 함
      const s0 = await simulateOrder(pool, { custSeq: t.custSeq, currSeq: t.currSeq, bizUnit: bu, amt: 0 });
      pass = s0.isOverCredit === true;
    } else {
      const sAt = await simulateOrder(pool, { custSeq: t.custSeq, currSeq: t.currSeq, bizUnit: bu, amt: remain });
      const sOver = await simulateOrder(pool, { custSeq: t.custSeq, currSeq: t.currSeq, bizUnit: bu, amt: remain + EPS });
      pass = sAt.isOverCredit === false && sOver.isOverCredit === true;
    }
    if (pass) ok++;
    else { fail++; failures.push({ cust: t.custSeq, curr: t.currSeq, bu, remain, used, limit: t.limit }); }
    tuples++;
    if (tuples % 10 === 0) {
      const elapsedSec = ((Date.now() - t0) / 1000).toFixed(1);
      console.log(`  진행 ${tuples}튜플 (OK ${ok} / FAIL ${fail}) ${elapsedSec}s`);
    }
  }
}

console.log(`OK ${ok} / FAIL ${fail}`);
if (fail > 0) { console.error('FAILURES:', JSON.stringify(failures, null, 1)); process.exit(1); }
console.log('EQUIVALENCE GATE PASS');
await pool.close();
