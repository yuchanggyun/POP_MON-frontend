/**
 * 실행: cd frontend && node lib/__smoke__/slPartsAuto.smoke.mjs
 * 실 DB(.206 EVDM) READ-ONLY 접속. 수동 실행 전용.
 */
import { getPool } from '../db.mjs';
import { getFiscalStartYM, queryBacklog } from '../slPartsAuto.mjs';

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
process.exit(0);
