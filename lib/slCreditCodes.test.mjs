import { test } from 'node:test';
import assert from 'node:assert';
import {
  PROC_TYPE, interpretSimulation, fmtAmt, ymdDash, usagePct, pctBadge,
} from './slCreditCodes.mjs';

test('interpretSimulation: 미초과면 procType 무관하게 pass (★ProcType은 정책값)', () => {
  assert.strictEqual(interpretSimulation({ isOverCredit: false, procType: PROC_TYPE.BLOCK }).verdict, 'pass');
});

test('interpretSimulation: 초과 시 procType으로 강도 결정', () => {
  assert.strictEqual(interpretSimulation({ isOverCredit: true, procType: PROC_TYPE.WARN }).verdict, 'warn');
  assert.strictEqual(interpretSimulation({ isOverCredit: true, procType: PROC_TYPE.BLOCK }).verdict, 'block');
  assert.strictEqual(interpretSimulation({ isOverCredit: true, procType: PROC_TYPE.PASS }).verdict, 'pass');
});

test('interpretSimulation: 초과 + 미지 procType은 보수적으로 warn', () => {
  assert.strictEqual(interpretSimulation({ isOverCredit: true, procType: 9999 }).verdict, 'warn');
});

test('fmtAmt / ymdDash', () => {
  assert.strictEqual(fmtAmt(3255000), '3,255,000');
  assert.strictEqual(fmtAmt(null), '-');
  assert.strictEqual(ymdDash('20260701'), '2026-07-01');
  assert.strictEqual(ymdDash(''), '');
});

test('usagePct / pctBadge', () => {
  assert.strictEqual(usagePct(50, 200), 25);
  assert.strictEqual(usagePct(10, 0), null);
  assert.strictEqual(pctBadge(95, false), 'warn');
  assert.strictEqual(pctBadge(50, true), 'over');
  assert.strictEqual(pctBadge(null, false), 'none');
  assert.strictEqual(pctBadge(50, false), 'ok');
});
