/**
 * 실행: cd frontend && node lib/__smoke__/slPartsAuto.smoke.mjs
 * 실 DB(.206 EVDM) READ-ONLY 접속. 수동 실행 전용.
 */
import { getPool } from '../db.mjs';
import { getFiscalStartYM, queryBacklog, queryTargets } from '../slPartsAuto.mjs';

const pool = await getPool();
const ym = await getFiscalStartYM(pool);
console.log('FiscalStartYM =', ym);

if (!/^\d{6}$/.test(ym)) throw new Error(`형식 오류: ${ym}`);
const nowYM = new Date().toISOString().slice(0, 7).replace('-', '');
if (ym > nowYM) throw new Error(`시작월이 현재월보다 미래: ${ym} > ${nowYM}`);
console.log('OK');

const t0 = Date.now();
const backlog = await queryBacklog(pool, { months: 12 });
console.log('backlog lines =', backlog.length, `(${Date.now() - t0}ms)`);

// 스펙 §5 실측: 269라인 / 96건 / 잔량합 821 / 음수 0
const orders = new Set(backlog.map((r) => r.orderSeq));
const sum = backlog.reduce((a, r) => a + r.remainQty, 0);
const neg = backlog.filter((r) => r.remainQty < 0);
console.log('orders =', orders.size, '/ remainSum =', sum, '/ negative =', neg.length);

if (neg.length > 0) throw new Error(`음수 잔량 ${neg.length}건 — ADD_DEL 가중 누락 의심`);
if (backlog.length === 0) throw new Error('백로그 0행 — 필터 오류 의심');
console.log('OK backlog');

const t1 = Date.now();
const targets = await queryTargets(pool, { months: 12 });
console.log('targets =', targets.length, `(${Date.now() - t1}ms)`);

const byBadge = targets.reduce((a, r) => { a[r.badge] = (a[r.badge] || 0) + 1; return a; }, {});
console.log('badges =', byBadge);

// 스펙 §5 실측(269 기준): ok 145(53.9%) / short 118(43.9%) / notStockManaged 5 / noWarehouse 1
const shortPct = (byBadge.short || 0) / targets.length * 100;
console.log('short% =', shortPct.toFixed(1));
if (shortPct < 30 || shortPct > 60) {
  throw new Error(`재고부족 비율 ${shortPct.toFixed(1)}% — 실측 43.9%에서 크게 벗어남. 산식 확인 필요`);
}
console.log('OK targets');
process.exit(0);
