import { test } from 'node:test';
import assert from 'node:assert';
import { TARGET_COLS, judgeBadge, PARTS_WH_SEQ, PARTS_BIZ_UNITS, judgeOrderBadge, groupOrders } from './slPartsAutoCodes.mjs';

test('TARGET_COLS: key/label 필수, 중복 key 없음', () => {
  assert.ok(TARGET_COLS.length > 0);
  for (const c of TARGET_COLS) {
    assert.ok(c.key, 'key 필요');
    assert.ok(c.label, 'label 필요');
  }
  const keys = TARGET_COLS.map((c) => c.key);
  assert.strictEqual(new Set(keys).size, keys.length, 'key 중복');
});

// 최종 리뷰 수정 4: orderDate는 원문 YYYYMMDD가 아니라 ymdDash로 렌더해야 한다
test('TARGET_COLS: orderDate는 kind=ymd (형제 그리드와 동일 렌더 규칙)', () => {
  const col = TARGET_COLS.find((c) => c.key === 'orderDate');
  assert.ok(col, 'orderDate 컬럼 필요');
  assert.strictEqual(col.kind, 'ymd');
});

test('judgeBadge: 가용 >= 잔량 → ok, 선택 가능', () => {
  const r = judgeBadge({ remainQty: 2, availQty: 5, whSeq: 1085, isQty: '0' });
  assert.strictEqual(r.badge, 'ok');
  assert.strictEqual(r.selectable, true);
});

test('judgeBadge: 가용 == 잔량 → ok (경계)', () => {
  const r = judgeBadge({ remainQty: 5, availQty: 5, whSeq: 1085, isQty: '0' });
  assert.strictEqual(r.badge, 'ok');
});

// 실측 표본: 96330001D023/HYD. HOSE, WH1085, 필요 2, 가용 0
test('judgeBadge: 가용 < 잔량 → short, 선택 불가, 필요/가용 표기', () => {
  const r = judgeBadge({ remainQty: 2, availQty: 0, whSeq: 1085, isQty: '0' });
  assert.strictEqual(r.badge, 'short');
  assert.strictEqual(r.selectable, false);
  assert.match(r.label, /2/);
  assert.match(r.label, /0/);
});

// 실측: 탈락 6종(운송비 등)이 백로그 5라인에 등장
test('judgeBadge: isQty=1(비물리 품목) → notStockManaged, 재고보다 우선', () => {
  const r = judgeBadge({ remainQty: 1, availQty: 0, whSeq: 1085, isQty: '1' });
  assert.strictEqual(r.badge, 'notStockManaged');
  assert.strictEqual(r.selectable, false);
});

test('judgeBadge: whSeq=0 → noWarehouse, 선택 불가', () => {
  const r = judgeBadge({ remainQty: 1, availQty: 99, whSeq: 0, isQty: '0' });
  assert.strictEqual(r.badge, 'noWarehouse');
  assert.strictEqual(r.selectable, false);
});

test('judgeBadge: 입력 객체를 변형하지 않는다', () => {
  const input = { remainQty: 2, availQty: 0, whSeq: 1085, isQty: '0' };
  const snapshot = JSON.stringify(input);
  judgeBadge(input);
  assert.strictEqual(JSON.stringify(input), snapshot);
});

// ---- 수주 단위 판정 (2026-07-21 파이프라인 스펙 §1, 2026-07-31 판정 축 창고→사업부 전환) ----
// whSeq는 실측상 남겨두되(라인 실필드) 판정에는 더 이상 관여하지 않는다 — bizUnit이 판정 축.
const L = (over = {}) => ({
  orderSeq: 1, orderSerl: 1, orderNo: 'K1', orderDate: '20260701', custName: 'C',
  whSeq: 782, bizUnit: 1, isQty: '0', remainQty: 5, availQty: 10, ...over,
});

test('PARTS_WH_SEQ는 782 (레거시 참조용 상수 — 판정 로직 미사용)', () => {
  assert.strictEqual(PARTS_WH_SEQ, 782);
});

test('PARTS_BIZ_UNITS: 4개 화이트리스트(1=CP,2=특장,5=AT,7=RD), freeze', () => {
  assert.deepStrictEqual(PARTS_BIZ_UNITS, { 1: 'CP', 2: '특장', 5: 'AT', 7: 'RD' });
  assert.ok(Object.isFrozen(PARTS_BIZ_UNITS));
});

// ① 화이트리스트 4사업부 각각 target 판정
for (const [code, name] of Object.entries(PARTS_BIZ_UNITS)) {
  test(`bizUnit=${code}(${name})+재고충족 → target/선택가능`, () => {
    const j = judgeOrderBadge([L({ bizUnit: Number(code) }), L({ orderSerl: 2, bizUnit: Number(code) })]);
    assert.strictEqual(j.badge, 'target');
    assert.strictEqual(j.selectable, true);
  });
}

test('대상 사업부 수주에 1라인이라도 재고부족 → short/선택불가', () => {
  const j = judgeOrderBadge([L(), L({ orderSerl: 2, availQty: 1 })]);
  assert.strictEqual(j.badge, 'short');
  assert.strictEqual(j.selectable, false);
});

// ② 미등재 사업부(예: 6·11·17)는 otherBizUnit·선택불가
test('화이트리스트 밖 사업부(6·11·17) → otherBizUnit/선택불가', () => {
  assert.strictEqual(judgeOrderBadge([L({ bizUnit: 6 })]).badge, 'otherBizUnit');
  assert.strictEqual(judgeOrderBadge([L({ bizUnit: 11 })]).badge, 'otherBizUnit');
  assert.strictEqual(judgeOrderBadge([L({ bizUnit: 17 })]).badge, 'otherBizUnit');
  assert.strictEqual(judgeOrderBadge([L({ bizUnit: 17 })]).selectable, false);
});

// ③ bizUnit 누락 시 throw (fail-loud — 조용한 통과 금지)
test('라인에 bizUnit 필드 자체가 없으면 throw', () => {
  const noBizUnit = L();
  delete noBizUnit.bizUnit;
  assert.throws(() => judgeOrderBadge([noBizUnit]), /bizUnit/);
});

test('bizUnit이 null이어도 throw (일부 라인만 null이어도 즉시 차단)', () => {
  assert.throws(() => judgeOrderBadge([L(), L({ orderSerl: 2, bizUnit: null })]), /bizUnit/);
});

// ④ 기존 우선순위 유지: otherBizUnit > hasNonStockLine > short > hasDeliveryReq > target
test('대상 사업부이나 재고외 품목(isQty=1) 포함 → hasNonStockLine/선택불가', () => {
  const j = judgeOrderBadge([L(), L({ orderSerl: 2, isQty: '1' })]);
  assert.strictEqual(j.badge, 'hasNonStockLine');
  assert.strictEqual(j.selectable, false);
});

test('대상외 사업부 + 재고외 품목 동시 → otherBizUnit 우선(최우선 판정)', () => {
  const j = judgeOrderBadge([L({ bizUnit: 6, isQty: '1' })]);
  assert.strictEqual(j.badge, 'otherBizUnit');
});

test('대상외 사업부 + 재고부족 동시 → otherBizUnit 우선', () => {
  const j = judgeOrderBadge([L({ bizUnit: 6, availQty: 0 })]);
  assert.strictEqual(j.badge, 'otherBizUnit');
});

// ---- 출하의뢰(From19->To16) 보유 제외 배지 (2026-07-22 사용자 확정, 축 전환과 무관 — 유지) ----
test('대상 사업부+재고충족+출하의뢰 보유 → hasDeliveryReq/선택불가', () => {
  const j = judgeOrderBadge([
    L({ hasDeliveryReq: true }),
    L({ orderSerl: 2, hasDeliveryReq: true }),
  ]);
  assert.strictEqual(j.badge, 'hasDeliveryReq');
  assert.strictEqual(j.selectable, false);
});

test('출하의뢰 보유 + 재고부족 동시 → short 우선(재고부족 체크가 먼저)', () => {
  const j = judgeOrderBadge([
    L({ hasDeliveryReq: true, availQty: 1 }),
    L({ orderSerl: 2, hasDeliveryReq: true }),
  ]);
  assert.strictEqual(j.badge, 'short');
});

test('출하의뢰 보유 + 대상외 사업부 동시 → otherBizUnit 우선', () => {
  const j = judgeOrderBadge([
    L({ bizUnit: 6, hasDeliveryReq: true }),
    L({ orderSerl: 2, bizUnit: 6, hasDeliveryReq: true }),
  ]);
  assert.strictEqual(j.badge, 'otherBizUnit');
});

test('출하의뢰 없음(hasDeliveryReq 미지정) → 기존과 동일 target', () => {
  const j = judgeOrderBadge([L(), L({ orderSerl: 2 })]);
  assert.strictEqual(j.badge, 'target');
});

test('빈 라인 배열은 throw', () => assert.throws(() => judgeOrderBadge([])));

// ⑥ 한 수주에 사업부가 섞이는 경우는 구조상 불가 — BizUnit은 _TSLOrder(수주 헤더) 필드라
// 수주 라인(_TSLOrderItem)마다 다른 값을 가질 수 없다. WHSeq는 라인 필드라 혼재가 실제로
// 가능했지만(예전 mixedWh 배지), BizUnit은 헤더에서 라인으로 그대로 흘러내려오는 값이라
// "혼합 사업부" 수주 자체가 존재하지 않는다. 그래서 judgeOrderBadge는 대표값(lines[0].bizUnit)
// 하나만 검사하며, 이 결정을 검증하는 "혼합값이면 대표값을 쓴다"는 별도 테스트를 두지 않는다
// (그 입력 자체가 실 데이터에서 나올 수 없으므로 — 대신 아래 테스트로 대표값 사용 동작만 명시).
test('대표값(lines[0].bizUnit) 기준 판정 — 구조상 실제로는 전 라인 동일값', () => {
  const j = judgeOrderBadge([L({ bizUnit: 5 }), L({ orderSerl: 2, bizUnit: 5 })]);
  assert.strictEqual(j.badge, 'target');
});

test('groupOrders: 수주별 그룹 + 판정 부착 + 입력 비변이', () => {
  const rows = [L(), L({ orderSerl: 2 }), L({ orderSeq: 2, orderNo: 'K2', bizUnit: 6 })];
  const snapshot = JSON.stringify(rows);
  const g = groupOrders(rows);
  assert.strictEqual(g.length, 2);
  assert.strictEqual(g[0].lines.length, 2);
  assert.strictEqual(g[0].badge, 'target');
  assert.strictEqual(g[1].badge, 'otherBizUnit');
  assert.strictEqual(JSON.stringify(rows), snapshot); // 비변이
});

test('groupOrders: 출하의뢰 보유 라인 → hasDeliveryReq 배지 부착', () => {
  const rows = [L({ hasDeliveryReq: true }), L({ orderSerl: 2, hasDeliveryReq: true })];
  const g = groupOrders(rows);
  assert.strictEqual(g[0].badge, 'hasDeliveryReq');
  assert.strictEqual(g[0].selectable, false);
});
