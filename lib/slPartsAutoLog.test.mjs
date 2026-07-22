import { test } from 'node:test';
import assert from 'node:assert/strict';
import { truncate, createRun, logStep, closeRun } from './slPartsAutoLog.mjs';

test('truncate: null/undefined는 null 유지', () => {
  assert.equal(truncate(null, 1000), null);
  assert.equal(truncate(undefined, 1000), null);
});

test('truncate: max 이하는 그대로', () => {
  assert.equal(truncate('abc', 1000), 'abc');
  assert.equal(truncate('', 50), '');
});

test('truncate: max 초과는 1000자로 절단 (ErrMsg 계약)', () => {
  const long = 'x'.repeat(1500);
  const out = truncate(long, 1000);
  assert.equal(out.length, 1000);
  assert.equal(out, 'x'.repeat(1000));
});

test('truncate: 경계값(정확히 max) — 절단 없음', () => {
  const exact = 'y'.repeat(1000);
  assert.equal(truncate(exact, 1000), exact);
});

// 아래는 유효성 검사만 검증 — 전부 pool.request() 호출 전에 throw하므로 pool=null로도 안전.
test('createRun: userSeq 비정수/0/음수 거부', async () => {
  await assert.rejects(() => createRun(null, { userSeq: 0, targetCnt: 1 }), /userSeq/);
  await assert.rejects(() => createRun(null, { userSeq: -1, targetCnt: 1 }), /userSeq/);
  await assert.rejects(() => createRun(null, { userSeq: 1.5, targetCnt: 1 }), /userSeq/);
});

test('createRun: targetCnt 음수 거부(0은 허용)', async () => {
  await assert.rejects(() => createRun(null, { userSeq: 1, targetCnt: -1 }), /targetCnt/);
});

test('logStep: step은 1|2|3만 허용', async () => {
  await assert.rejects(() => logStep(null, { runSeq: 1, orderSeq: 1, step: 0, status: 'O' }), /step/);
  await assert.rejects(() => logStep(null, { runSeq: 1, orderSeq: 1, step: 4, status: 'O' }), /step/);
});

test('logStep: status는 O|F|S|R만 허용', async () => {
  await assert.rejects(() => logStep(null, { runSeq: 1, orderSeq: 1, status: 'X' }), /status/);
  await assert.rejects(() => logStep(null, { runSeq: 1, orderSeq: 1, status: '' }), /status/);
});

test('logStep: runSeq/orderSeq 양의 정수 아니면 거부', async () => {
  await assert.rejects(() => logStep(null, { runSeq: 0, orderSeq: 1, status: 'O' }), /runSeq/);
  await assert.rejects(() => logStep(null, { runSeq: 1, orderSeq: -5, status: 'O' }), /orderSeq/);
});

test('closeRun: 카운트 음수 거부', async () => {
  await assert.rejects(() => closeRun(null, { runSeq: 1, okCnt: -1, failCnt: 0, skipCnt: 0 }), /okCnt/);
  await assert.rejects(() => closeRun(null, { runSeq: 1, okCnt: 0, failCnt: -1, skipCnt: 0 }), /failCnt/);
  await assert.rejects(() => closeRun(null, { runSeq: 1, okCnt: 0, failCnt: 0, skipCnt: -1 }), /skipCnt/);
});

test('closeRun: runSeq 비정수 거부', async () => {
  await assert.rejects(() => closeRun(null, { runSeq: 0, okCnt: 0, failCnt: 0, skipCnt: 0 }), /runSeq/);
});

// nullableInt fail-loud 검증 (invoiceSeq/billSeq 경유)
test('logStep: invoiceSeq 비정수 거부 (fail-loud)', async () => {
  await assert.rejects(() => logStep(null, { runSeq: 1, orderSeq: 1, status: 'O', invoiceSeq: 'abc' }), /invoiceSeq.*must be integer/);
});

test('logStep: invoiceSeq NaN 거부 (fail-loud)', async () => {
  await assert.rejects(() => logStep(null, { runSeq: 1, orderSeq: 1, status: 'O', invoiceSeq: NaN }), /invoiceSeq.*must be integer/);
});

test('logStep: billSeq 비정수 거부 (fail-loud)', async () => {
  await assert.rejects(() => logStep(null, { runSeq: 1, orderSeq: 1, status: 'O', billSeq: 'xyz' }), /invoiceSeq.*must be integer/);
});
