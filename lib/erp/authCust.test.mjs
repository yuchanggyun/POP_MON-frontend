import { test } from 'node:test';
import assert from 'node:assert';
import { resolveEffectiveCustSeq } from './authCust.mjs';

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
