import { test } from 'node:test';
import assert from 'node:assert';
import { TARGET_COLS, judgeBadge, PARTS_WH_SEQ, judgeOrderBadge, groupOrders } from './slPartsAutoCodes.mjs';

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

// ---- 수주 단위 판정 (2026-07-21 파이프라인 스펙 §1) ----
const L = (over = {}) => ({
  orderSeq: 1, orderSerl: 1, orderNo: 'K1', orderDate: '20260701', custName: 'C',
  whSeq: 782, isQty: '0', remainQty: 5, availQty: 10, ...over,
});

test('PARTS_WH_SEQ는 782', () => assert.strictEqual(PARTS_WH_SEQ, 782));

test('전 라인 782+재고충족 → target/선택가능', () => {
  const j = judgeOrderBadge([L(), L({ orderSerl: 2 })]);
  assert.strictEqual(j.badge, 'target');
  assert.strictEqual(j.selectable, true);
});

test('782 수주에 1라인이라도 부족 → short/선택불가', () => {
  const j = judgeOrderBadge([L(), L({ orderSerl: 2, availQty: 1 })]);
  assert.strictEqual(j.badge, 'short');
  assert.strictEqual(j.selectable, false);
});

test('782+타창고 혼재 → mixedWh/선택불가', () => {
  const j = judgeOrderBadge([L(), L({ orderSerl: 2, whSeq: 1291 })]);
  assert.strictEqual(j.badge, 'mixedWh');
  assert.strictEqual(j.selectable, false);
});

test('782 없음 → otherWh/선택불가 (창고미지정 0 포함)', () => {
  assert.strictEqual(judgeOrderBadge([L({ whSeq: 1291 })]).badge, 'otherWh');
  assert.strictEqual(judgeOrderBadge([L({ whSeq: 0 })]).badge, 'otherWh');
});

test('전 라인 782이나 재고외 품목(isQty=1) 포함 → hasNonStockLine/선택불가', () => {
  const j = judgeOrderBadge([L(), L({ orderSerl: 2, isQty: '1' })]);
  assert.strictEqual(j.badge, 'hasNonStockLine');
  assert.strictEqual(j.selectable, false);
});

// ---- 출하의뢰(From19->To16) 보유 제외 배지 (2026-07-22 사용자 확정) ----
test('전 라인 782+재고충족+출하의뢰 보유 → hasDeliveryReq/선택불가', () => {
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

test('출하의뢰 보유 + 혼합창고 동시 → mixedWh 우선', () => {
  const j = judgeOrderBadge([
    L({ hasDeliveryReq: true }),
    L({ orderSerl: 2, whSeq: 1291, hasDeliveryReq: true }),
  ]);
  assert.strictEqual(j.badge, 'mixedWh');
});

test('출하의뢰 없음(hasDeliveryReq 미지정) → 기존과 동일 target', () => {
  const j = judgeOrderBadge([L(), L({ orderSerl: 2 })]);
  assert.strictEqual(j.badge, 'target');
});

test('빈 라인 배열은 throw', () => assert.throws(() => judgeOrderBadge([])));

test('groupOrders: 수주별 그룹 + 판정 부착 + 입력 비변이', () => {
  const rows = [L(), L({ orderSerl: 2 }), L({ orderSeq: 2, orderNo: 'K2', whSeq: 1291 })];
  const snapshot = JSON.stringify(rows);
  const g = groupOrders(rows);
  assert.strictEqual(g.length, 2);
  assert.strictEqual(g[0].lines.length, 2);
  assert.strictEqual(g[0].badge, 'target');
  assert.strictEqual(g[1].badge, 'otherWh');
  assert.strictEqual(JSON.stringify(rows), snapshot); // 비변이
});

test('groupOrders: 출하의뢰 보유 라인 → hasDeliveryReq 배지 부착', () => {
  const rows = [L({ hasDeliveryReq: true }), L({ orderSerl: 2, hasDeliveryReq: true })];
  const g = groupOrders(rows);
  assert.strictEqual(g[0].badge, 'hasDeliveryReq');
  assert.strictEqual(g[0].selectable, false);
});
