/**
 * 실행: cd frontend && node lib/__smoke__/slPartsAuto.smoke.mjs
 * 실 DB(.206 EVDM) READ-ONLY 접속. 수동 실행 전용.
 */
import { getPool } from '../db.mjs';
import { getFiscalStartYM, queryBacklog, queryTargets, countNegativeRemain } from '../slPartsAuto.mjs';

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

// 참고치(실시간 데이터라 매일 달라짐 — 스모크 출력이 최신 실측)
const orders = new Set(backlog.map((r) => r.orderSeq));
const sum = backlog.reduce((a, r) => a + r.remainQty, 0);
console.log('orders =', orders.size, '/ remainSum =', sum);

// ★ queryBacklog는 최종 `WHERE > 0` 필터 때문에 여기 도달하는 행에는 음수가 절대 없다
//   (이 필터를 무력화하지 않는 한 아래 체크는 항상 0 — 정보용일 뿐 회귀 가드가 아니다).
const neg = backlog.filter((r) => r.remainQty < 0);
console.log('negative (참고, 항상 0이어야 정상) =', neg.length);
if (neg.length > 0) throw new Error(`음수 잔량 ${neg.length}건 — 있어서는 안 되는 상태(로직 오류)`);
if (backlog.length === 0) throw new Error('백로그 0행 — 필터 오류 의심');
console.log('OK backlog');

// ★★ 진짜 회귀 가드(수정 2, 최종 리뷰) — `> 0` 필터를 뺀 동일 CTE로 음수 건수를 직접 센다.
//    ADD_DEL 가중이 빠지면 취소분 189,578행이 그대로 합산되어 574행이 음수로 떨어진다.
//    이 가드가 이 산식의 유일한 회귀 안전망이다(서브2는 remainQty를 그대로 명세서 수량으로 소비).
const t0b = Date.now();
const negCount = await countNegativeRemain(pool, { months: 12 });
console.log('countNegativeRemain =', negCount, `(${Date.now() - t0b}ms)`);
if (negCount !== 0) {
  throw new Error(`ADD_DEL 가중 회귀 감지: 음수 잔량 ${negCount}건 — 취소분이 가중 없이 합산되고 있음`);
}
console.log('OK negative-guard');

const t1 = Date.now();
const targets = await queryTargets(pool, { months: 12 });
console.log('targets =', targets.length, `(${Date.now() - t1}ms)`);

const byBadge = targets.reduce((a, r) => { a[r.badge] = (a[r.badge] || 0) + 1; return a; }, {});
console.log('badges =', byBadge);

// 참고 스냅샷(2026-07-15 측정, 269라인 기준): ok 145(53.9%) / short 118(43.9%) / notStockManaged 5 / noWarehouse 1
// ⚠ 실시간 ERP 데이터라 행수·분포는 매일 변동한다(정상). 아래 30~60% 게이트만 회귀 판정 기준이다.
const shortPct = (byBadge.short || 0) / targets.length * 100;
console.log('short% =', shortPct.toFixed(1));
if (shortPct < 30 || shortPct > 60) {
  throw new Error(`재고부족 비율 ${shortPct.toFixed(1)}% — 실측 43.9%에서 크게 벗어남. 산식 확인 필요`);
}
console.log('OK targets');
process.exit(0);
