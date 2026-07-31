/**
 * 실행: cd frontend && node lib/__smoke__/slPartsAutoOrders.smoke.mjs
 * 수주 단위 판정 동등성: 웹 판정(groupOrders) vs .206 독립 SQL 재분류.
 * READ-ONLY. 실시간 데이터라 절대값이 아닌 "동일 시점 상호 일치"를 판정한다.
 *
 * [2026-07-31 재작성] 판정 축 창고(WHSeq=782)→사업부(BizUnit)로 전환(Task1 14e305e·Task2 dad89f7).
 * 가드3(구 "창고 구성 동등성")을 "사업부 구성 동등성"으로 교체 — 웹이 나른 bizUnit을 믿지 않고
 * _TSLOrder.BizUnit을 독립 재조회해 대조한다. 가드1(파티션)·가드2(내부 일관성)도 새 축에 맞춰 갱신.
 *
 * ⚠ queryTargets는 내부에서 getFiscalStartYM → _SACGetAccTerm(SP)을 EXEC한다. 이 SP는 권한 회수
 *   이력이 있어(브리프 경고) 재현 시점에 따라 실패할 수 있다. 그래서 이 스모크는:
 *   1) queryBacklog(테이블 SELECT만, SP 의존 없음 — 항상 가동)를 기본 데이터원으로 삼고,
 *   2) queryTargets는 "되면 쓰고 안 되면 SKIP + 그 사실을 출력"으로 방어한다(조용한 통과 금지).
 *   재고(가용재고 비교/출하의뢰) 관련 내부 일관성은 queryTargets가 성공했을 때만 검증되고,
 *   실패 시 그 사실이 콘솔에 명시적으로 찍힌다 — 실행 성공(SMOKE PASS)이 곧 재고 검증 성공을
 *   의미하지 않는다는 것을 출력으로 드러낸다.
 */
import { getPool } from '../db.mjs';
import { queryBacklog, queryTargets } from '../slPartsAuto.mjs';
import { groupOrders, PARTS_BIZ_UNITS } from '../slPartsAutoCodes.mjs';

const pool = await getPool();

// ---- 데이터 확보: queryBacklog(항상 가동)를 기본으로, queryTargets는 되면 보너스로 얹는다 ----
const backlog = await queryBacklog(pool, { months: 12 });
if (backlog.length === 0) throw new Error('백로그 0행 — 스모크 무의미(필터 확인)');

let targetRows = null;
let targetsSkipReason = null;
try {
  targetRows = await queryTargets(pool, { months: 12 });
} catch (e) {
  targetsSkipReason = e.message;
}

// 이 스모크의 "웹 판정" 기준: queryTargets 가동 시 그 결과(재고 포함 완전판정),
// 실패 시 queryBacklog(사업부 축만 유효 — 재고 관련 배지는 신뢰하지 않는다).
const rows = targetRows ?? backlog;
const orders = groupOrders(rows);

// 가드 1: 그룹핑은 파티션이다 — 라인 유실/중복 0
const lineSum = orders.reduce((a, o) => a + o.lines.length, 0);
if (lineSum !== rows.length) throw new Error(`파티션 위반: ${lineSum} != ${rows.length}`);
for (const o of orders) {
  if (o.lines.some((l) => l.orderSeq !== o.orderSeq)) throw new Error(`orderSeq 혼입: ${o.orderSeq}`);
}
console.log('OK 파티션', orders.length, '건 /', lineSum, '라인', targetRows ? '(queryTargets)' : '(queryBacklog — targets SKIP)');

// 가드 2: 판정 내부 일관성(사업부 축) — otherBizUnit 판정 ⟺ 대표 bizUnit이 화이트리스트 밖,
//   그리고 한 수주 안의 라인은 bizUnit이 섞일 수 없다(_TSLOrder 헤더 필드, 구조적 불변식).
for (const o of orders) {
  const bizUnit = Number(o.lines[0].bizUnit);
  const inWhitelist = Object.prototype.hasOwnProperty.call(PARTS_BIZ_UNITS, bizUnit);
  if (o.badge === 'otherBizUnit' && inWhitelist) throw new Error(`otherBizUnit인데 화이트리스트 소속: ${o.orderSeq}`);
  if (o.badge !== 'otherBizUnit' && !inWhitelist) throw new Error(`화이트리스트 밖인데 otherBizUnit 아님: ${o.orderSeq}`);
  if (o.lines.some((l) => Number(l.bizUnit) !== bizUnit)) throw new Error(`수주 내 bizUnit 혼입(구조상 불가여야 함): ${o.orderSeq}`);
}
console.log('OK 내부 일관성(사업부 축)', orders.length, '건');

// 가드 2-보너스: target 수주에 부적격 라인 없음(재고/재고외/출하의뢰) — queryTargets 성공 시에만 검증 가능
if (targetRows) {
  for (const o of orders.filter((x) => x.badge === 'target')) {
    if (o.lines.some((l) => String(l.isQty) === '1')) throw new Error(`target에 재고외 라인: ${o.orderSeq}`);
    if (o.lines.some((l) => Number(l.availQty) < Number(l.remainQty))) throw new Error(`target에 재고부족 라인: ${o.orderSeq}`);
    if (o.lines.some((l) => l.hasDeliveryReq)) throw new Error(`target에 출하의뢰 보유 라인: ${o.orderSeq}`);
  }
  console.log('OK 내부 일관성(재고/출하의뢰, queryTargets 가동)');
} else {
  console.log('SKIP 내부 일관성(재고/출하의뢰) — queryTargets 실패:', targetsSkipReason);
}

// 가드 3: 사업부 구성 동등성 — 독립 SQL이 같은 OrderSeq로 _TSLOrder.BizUnit을 재조회해 대조한다
//         (웹 행이 나른 bizUnit을 신뢰하지 않고 _TSLOrder에서 다시 읽는다)
const orderSeqs = [...new Set(rows.map((r) => Number(r.orderSeq)))];
if (orderSeqs.some((s) => !Number.isInteger(s))) throw new Error('비정수 orderSeq');
const r2 = await pool.request().query(`
  WITH K(OrderSeq) AS (SELECT * FROM (VALUES ${orderSeqs.map((s) => `(${s})`).join(',')}) V(OrderSeq))
  SELECT K.OrderSeq, O.BizUnit
    FROM K
    JOIN _TSLOrder O WITH (NOLOCK)
      ON O.CompanySeq = 1 AND O.OrderSeq = K.OrderSeq`);
const sqlBizUnit = new Map(r2.recordset.map((x) => [x.OrderSeq, Number(x.BizUnit)]));

let mismatch = 0;
for (const o of orders) {
  const webBizUnit = Number(o.lines[0].bizUnit);
  const dbBizUnit = sqlBizUnit.get(o.orderSeq);
  const webIn = Object.prototype.hasOwnProperty.call(PARTS_BIZ_UNITS, webBizUnit);
  const dbIn = dbBizUnit !== undefined
    && Object.prototype.hasOwnProperty.call(PARTS_BIZ_UNITS, dbBizUnit);
  if (webBizUnit !== dbBizUnit || webIn !== dbIn) {
    mismatch++;
    console.error('불일치', o.orderSeq, 'web', webBizUnit, 'db', dbBizUnit);
  }
}
if (mismatch > 0) throw new Error(`사업부 구성 불일치 ${mismatch}건`);
console.log('OK 사업부 구성 동등성 (불일치 0 /', orders.length, '건)');

// ---- 배지 분포 (참고 — 실시간 데이터라 매일 변동. "확장 전" 축(창고 782 전용)은 Task1 전환
//      사유 자체가 백로그 0라인 실측이었다 — 사업부 축 전환 후 아래처럼 대상 후보가 발생한다) ----
console.log('참고: 확장 전 축(창고 782 전용)은 백로그 0라인 실측(Task1 전환 사유) → 아래는 확장 후(사업부 축) 실측');
const byBadge = orders.reduce((a, o) => { a[o.badge] = (a[o.badge] || 0) + 1; return a; }, {});
console.log('배지 분포(사업부 축, 현재) =', byBadge, '/ 전체', orders.length, '건');

console.log('SMOKE PASS');
process.exit(0);
