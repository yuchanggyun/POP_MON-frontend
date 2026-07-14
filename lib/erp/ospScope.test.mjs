import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveScope, ownershipVerdict, VENDOR_USER_TYPE } from './ospScope.mjs';

test('resolveScope: 무세션/무효 → authed:false', () => {
  assert.deepEqual(resolveScope(null), { authed: false, scoped: false, custSeq: 0 });
  assert.deepEqual(resolveScope(undefined), { authed: false, scoped: false, custSeq: 0 });
  assert.equal(resolveScope('x').authed, false);
});

test('resolveScope: 벤더(1002+custSeq>0) → scoped', () => {
  const s = resolveScope({ userType: VENDOR_USER_TYPE, custSeq: 50886 });
  assert.deepEqual(s, { authed: true, scoped: true, custSeq: 50886 });
});

test('resolveScope: 벤더인데 custSeq<=0 → 내부 취급(scoped:false)', () => {
  assert.equal(resolveScope({ userType: 1002, custSeq: 0 }).scoped, false);
  assert.equal(resolveScope({ userType: 1002, custSeq: -1 }).scoped, false);
});

test('resolveScope: 내부(1001)/필드누락 → authed:true, scoped:false, custSeq:0', () => {
  assert.deepEqual(resolveScope({ userType: 1001, custSeq: 0 }), { authed: true, scoped: false, custSeq: 0 });
  assert.deepEqual(resolveScope({ userName: 'x' }), { authed: true, scoped: false, custSeq: 0 });
});

test('ownershipVerdict: 미스코프면 항상 허용', () => {
  assert.equal(ownershipVerdict(999, { scoped: false }).allowed, true);
  assert.equal(ownershipVerdict(999, null).allowed, true);
});

test('ownershipVerdict: 스코프면 custSeq 일치만 허용', () => {
  assert.equal(ownershipVerdict(50886, { scoped: true, custSeq: 50886 }).allowed, true);
  assert.equal(ownershipVerdict(73253, { scoped: true, custSeq: 50886 }).allowed, false);
});
