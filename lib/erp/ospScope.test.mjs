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

test('resolveScope: 벤더인데 custSeq=0 → 내부 취급(scoped:false)', () => {
  assert.equal(resolveScope({ userType: 1002, custSeq: 0 }).scoped, false);
});

// [2026-08-06 의도적 동작 변경] 이전 이 테스트는 `custSeq:-1` 도 `scoped:false`(내부 취급)로 단언했다.
// 그때는 음수가 "값 없음"일 뿐이라 그 단언이 맞았지만, 지금은 음수가
// **"협력사인데 계약이 만료됨"** 이라는 확정된 의미를 갖는다(authCust.mjs CUST_SEQ_CONTRACT_EXPIRED).
// 그 상태를 내부 취급하면 **차단하려던 계정에 전체 조회를 열어주는** 정반대 결과가 된다.
test('resolveScope: 만료 센티널(음수) → scoped:true 로 두어 어떤 행과도 매칭 불가', () => {
  const s = resolveScope({ userType: 1002, custSeq: -1 });
  assert.equal(s.scoped, true, 'scoped:false 면 전체 조회가 되어 차단이 권한상승으로 뒤집힌다');
  assert.equal(resolveScope({ userType: 1001, custSeq: -1 }).scoped, true, 'UserType 과 무관하게 거부');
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
