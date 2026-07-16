import { test } from 'node:test';
import assert from 'node:assert';
import { TARGET_COLS, judgeBadge } from './slPartsAutoCodes.mjs';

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
