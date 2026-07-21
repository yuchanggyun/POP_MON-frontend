/**
 * 실행: cd frontend && node lib/__smoke__/slPartsAutoOrders.smoke.mjs
 * 수주 단위 판정 동등성: 웹 판정(groupOrders) vs .206 독립 SQL 재분류.
 * READ-ONLY. 실시간 데이터라 절대값이 아닌 "동일 시점 상호 일치"를 판정한다.
 */
import { getPool } from '../db.mjs';
import { queryTargets } from '../slPartsAuto.mjs';
import { groupOrders, PARTS_WH_SEQ } from '../slPartsAutoCodes.mjs';

const pool = await getPool();
const rows = await queryTargets(pool, { months: 12 });
const orders = groupOrders(rows);

// 가드 1: 그룹핑은 파티션이다 — 라인 유실/중복 0
const lineSum = orders.reduce((a, o) => a + o.lines.length, 0);
if (lineSum !== rows.length) throw new Error(`파티션 위반: ${lineSum} != ${rows.length}`);
for (const o of orders) {
  if (o.lines.some((l) => l.orderSeq !== o.orderSeq)) throw new Error(`orderSeq 혼입: ${o.orderSeq}`);
}
console.log('OK 파티션', orders.length, '건 /', lineSum, '라인');

// 가드 2: 판정 내부 일관성 — target 수주에 부족/재고외/비782 라인이 있으면 안 된다
for (const o of orders.filter((x) => x.badge === 'target')) {
  if (o.lines.some((l) => Number(l.whSeq) !== PARTS_WH_SEQ)) throw new Error(`target에 비782: ${o.orderSeq}`);
  if (o.lines.some((l) => Number(l.availQty) < Number(l.remainQty))) throw new Error(`target에 부족: ${o.orderSeq}`);
  if (o.lines.some((l) => String(l.isQty) === '1')) throw new Error(`target에 재고외: ${o.orderSeq}`);
}
console.log('OK 내부 일관성');

// 가드 3: 창고 구성 동등성 — 독립 SQL이 같은 (orderSeq, orderSerl) 키로 창고 구성을 재분류
//         (웹 행이 나른 whSeq를 신뢰하지 않고 _TSLOrderItem에서 다시 읽는다)
const keys = rows.map((r) => `(${Number(r.orderSeq)},${Number(r.orderSerl)})`);
if (keys.some((k) => /NaN/.test(k))) throw new Error('비정수 키');
const r2 = await pool.request().query(`
  WITH K(OrderSeq, OrderSerl) AS (SELECT * FROM (VALUES ${keys.join(',')}) V(OrderSeq, OrderSerl))
  SELECT K.OrderSeq,
         MIN(CASE WHEN OI.WHSeq = ${PARTS_WH_SEQ} THEN 1 ELSE 0 END) AS MinI,
         MAX(CASE WHEN OI.WHSeq = ${PARTS_WH_SEQ} THEN 1 ELSE 0 END) AS MaxI
    FROM K
    JOIN _TSLOrderItem OI WITH (NOLOCK)
      ON OI.CompanySeq = 1 AND OI.OrderSeq = K.OrderSeq AND OI.OrderSerl = K.OrderSerl
   GROUP BY K.OrderSeq`);
const sqlKind = new Map(r2.recordset.map((x) => [
  x.OrderSeq, x.MinI === 1 ? 'ALL782' : x.MaxI === 0 ? 'NONE782' : 'MIXED',
]));
let mismatch = 0;
for (const o of orders) {
  const web = (o.badge === 'mixedWh') ? 'MIXED'
    : (o.badge === 'otherWh') ? 'NONE782' : 'ALL782';
  const db = sqlKind.get(o.orderSeq);
  if (web !== db) { mismatch++; console.error('불일치', o.orderSeq, 'web', web, 'db', db); }
}
if (mismatch > 0) throw new Error(`창고 구성 불일치 ${mismatch}건`);
console.log('OK 창고 구성 동등성 (불일치 0 /', orders.length, '건)');

console.log('SMOKE PASS');
process.exit(0);
