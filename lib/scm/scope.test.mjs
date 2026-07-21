import { test } from 'node:test';
import assert from 'node:assert';
import { resolveCustScope } from './scope.mjs';

// red-green 핵심: 협력사 세션은 요청값을 "무시"해야 한다 — 이 테스트가 가드의 발화 증거다.
test('협력사 세션(custSeq≠0): 요청 custSeq를 무시하고 세션값 강제', () => {
  const r = resolveCustScope({ custSeq: 50886 }, 99999);
  assert.strictEqual(r.custSeq, 50886);
  assert.strictEqual(r.forced, true);
});

test('협력사 세션: 요청값 없어도 세션값 강제', () => {
  const r = resolveCustScope({ custSeq: 50886 }, undefined);
  assert.strictEqual(r.custSeq, 50886);
  assert.strictEqual(r.forced, true);
});

test('사내 세션(custSeq=0): 요청값 사용', () => {
  const r = resolveCustScope({ custSeq: 0 }, 50886);
  assert.strictEqual(r.custSeq, 50886);
  assert.strictEqual(r.forced, false);
});

test('사내 세션: 요청값 없으면 0(전체)', () => {
  assert.strictEqual(resolveCustScope({ custSeq: 0 }, undefined).custSeq, 0);
});

test('사내 세션: 비정상 요청값(음수/문자/NaN)은 0으로', () => {
  assert.strictEqual(resolveCustScope({ custSeq: 0 }, -5).custSeq, 0);
  assert.strictEqual(resolveCustScope({ custSeq: 0 }, 'abc').custSeq, 0);
});

test('세션 custSeq 결측은 0(사내)으로 간주하지 않고 예외 — 파손 세션 방어', () => {
  assert.throws(() => resolveCustScope({}, 1), /custSeq/);
  assert.throws(() => resolveCustScope(null, 1), /custSeq/);
});
