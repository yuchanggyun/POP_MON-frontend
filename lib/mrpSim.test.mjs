// frontend/lib/mrpSim.test.mjs — node:test. 실행: cd frontend && node --test lib/mrpSim.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import { SIM_COLS, toSimRows, dedupeSimOrders } from './mrpSim.mjs';

test('SIM_COLS — 시뮬 결과 컬럼 (14)', () => {
  const keys = SIM_COLS.map((c) => c.key);
  assert.deepEqual(keys, ['ItemNo','ItemName','Spec','UnitName','OrderQty','OrderPlanQty',
    'StkQty','InQty','OutQty','AtpQty','PoQty','OrderSerl','ItemSeq','UnitSeq']);
  assert.equal(SIM_COLS.find((c)=>c.key==='PoQty').label, '발주권고량');
});

test('toSimRows — 호기 선택 → SP 입력 행 (BizUnit/SpecSeq/OrderInfoSeq)', () => {
  const rows = toSimRows(2, [{ specSeq: 2002041, orderInfoSeq: 37 }, { specSeq: 2002041, orderInfoSeq: 127 }]);
  assert.deepEqual(rows, [
    { BizUnit: 2, SpecSeq: 2002041, OrderInfoSeq: 37 },
    { BizUnit: 2, SpecSeq: 2002041, OrderInfoSeq: 127 },
  ]);
});

test('toSimRows — 빈 선택은 빈 배열', () => {
  assert.deepEqual(toSimRows(2, []), []);
});

test('dedupeSimOrders — (specSeq, orderInfoSeq) 중복 제거, 원본 불변', () => {
  const input = [
    { specSeq: 2002041, orderInfoSeq: 37 },
    { specSeq: 2002041, orderInfoSeq: 127 },
    { specSeq: 2002041, orderInfoSeq: 37 },
  ];
  const inputCopy = input.map((o) => ({ ...o }));
  const result = dedupeSimOrders(input);
  assert.deepEqual(result, [
    { specSeq: 2002041, orderInfoSeq: 37 },
    { specSeq: 2002041, orderInfoSeq: 127 },
  ]);
  assert.deepEqual(input, inputCopy);
});
