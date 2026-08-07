import { test } from 'node:test';
import { resolveCustScope } from '../scm/scope.mjs';
import { resolveScope, ownershipVerdict } from './ospScope.mjs';
import assert from 'node:assert';
import { resolveEffectiveCustSeq, CUST_SEQ_CONTRACT_EXPIRED } from './authCust.mjs';

test('직결형: _TCAUser.CustSeq≠0이면 계약 조회값 무시하고 그대로', () => {
  assert.strictEqual(resolveEffectiveCustSeq(50886, [999]), 50886);
});
test('외주계약형: CustSeq=0 + 계약 1건 → 계약 CustSeq (미성 실측형)', () => {
  assert.strictEqual(resolveEffectiveCustSeq(0, [73253]), 73253);
});
test('사내: CustSeq=0 + 계약 없음 → 0', () => {
  assert.strictEqual(resolveEffectiveCustSeq(0, []), 0);
});
test('방어: 계약 다건이면 최솟값(결정적) — 실측상 전원 1건이나 데이터 변동 대비', () => {
  assert.strictEqual(resolveEffectiveCustSeq(0, [200, 100]), 100);
});
test('방어: 비정상 계약값(0/음수/NaN)은 무시', () => {
  assert.strictEqual(resolveEffectiveCustSeq(0, [0, -1, NaN]), 0);
});

// ── 계약 만료 처리 (2026-08-06) ────────────────────────────────────────────────
// ★★이 블록이 지키는 것: 만료 협력사를 **0으로 떨어뜨리면 사내가 되어 전 거래처가 열린다.**
//   차단하려던 것이 권한 상승으로 뒤집히는 결함이며, 실제로 그렇게 짰다가 잡았다.
test('만료 협력사는 0(사내)이 아니라 음수 센티널 — 권한 상승 방지', () => {
  assert.strictEqual(resolveEffectiveCustSeq(0, [], true), CUST_SEQ_CONTRACT_EXPIRED);
  assert.ok(CUST_SEQ_CONTRACT_EXPIRED < 0, '센티널은 음수여야 scope 들이 거부한다');
  assert.notStrictEqual(resolveEffectiveCustSeq(0, [], true), 0);
});

test('계약 이력이 아예 없으면 사내(0) — 만료와 구분한다', () => {
  assert.strictEqual(resolveEffectiveCustSeq(0, [], false), 0);
});

test('유효 계약이 하나라도 있으면 그 값 (만료분이 섞여도)', () => {
  assert.strictEqual(resolveEffectiveCustSeq(0, [73253], true), 73253);
});

test('직결형은 계약 상태와 무관하게 유지', () => {
  assert.strictEqual(resolveEffectiveCustSeq(50886, [], true), 50886);
});

// scope 들이 실제로 거부하는지 — 센티널만 정의하고 소비처가 안 막으면 의미가 없다
test('resolveCustScope — 만료 센티널은 예외로 거부(0으로 통과 금지)', () => {
  assert.throws(() => resolveCustScope({ custSeq: CUST_SEQ_CONTRACT_EXPIRED }, 0), /만료/);
});

test('ospScope.resolveScope — 만료 센티널은 scoped:true 로 두어 어떤 행과도 매칭되지 않는다', () => {
  const s = resolveScope({ userType: 1001, custSeq: CUST_SEQ_CONTRACT_EXPIRED });
  assert.strictEqual(s.scoped, true, 'scoped:false 면 전체 조회가 되어 차단이 뒤집힌다');
  assert.strictEqual(ownershipVerdict(23862, s).allowed, false);
  assert.strictEqual(ownershipVerdict(0, s).allowed, false);
});
