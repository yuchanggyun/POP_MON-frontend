// 실행: cd frontend && node --test lib/erp/screenSql.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import { normalizeChainRows } from './screenSql.mjs';

test('빈 입력 → 빈 배열', () => {
  assert.deepEqual(normalizeChainRows([]), []);
});

test('액션(PgmMethodSeq:ExecuteSeq)별 그룹 + 순서 보존', () => {
  const rows = [
    { PgmMethodSeq: 3, ExecuteSeq: 6, TargetControlName: '', OrderSeq: 2, SqlScriptID: '_SCOMConfirmDelete' },
    { PgmMethodSeq: 3, ExecuteSeq: 6, TargetControlName: '', OrderSeq: 3, SqlScriptID: '_SARBizTripCostCheck' },
    { PgmMethodSeq: 15, ExecuteSeq: 2, TargetControlName: 'btnSave', OrderSeq: 2, SqlScriptID: '_SCOMConfirmDelete' },
  ];
  const out = normalizeChainRows(rows);
  assert.equal(out.length, 2);
  assert.deepEqual(out[0], {
    pgmMethodSeq: 3, executeSeq: 6, target: '',
    steps: [{ orderSeq: 2, sp: '_SCOMConfirmDelete' }, { orderSeq: 3, sp: '_SARBizTripCostCheck' }],
  });
  assert.equal(out[1].pgmMethodSeq, 15);
  assert.equal(out[1].target, 'btnSave');
  assert.equal(out[1].steps.length, 1);
});

test('TargetControlName null → 빈문자열', () => {
  const out = normalizeChainRows([{ PgmMethodSeq: 1, ExecuteSeq: 1, TargetControlName: null, OrderSeq: 1, SqlScriptID: 'X' }]);
  assert.equal(out[0].target, '');
});
