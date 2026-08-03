// frontend/lib/bomHubMgmtWrite.test.mjs — 실행: cd frontend && node --test lib/bomHubMgmtWrite.test.mjs
// DB 미접속(pool 불필요) — 게이트/체인정의/락 순수함수/in-flight락/BAD_TAG 전부 control-flow 검증.
import test from 'node:test';
import assert from 'node:assert';
import { MGMT_CHAINS, isMgmtWriteEnabled, tryAcquireMgmtLock, releaseMgmtLock, execMgmtChain, _compareLock } from './bomHubMgmtWrite.mjs';

test('체인 정의 — 4계열·스텝·서비스·블록 (감사 §1-1 좌표)', () => {
  assert.deepStrictEqual(Object.keys(MGMT_CHAINS).sort(), ['commentSave','itemSave','orderInfoSave','structureDelete']);
  const oi = MGMT_CHAINS.orderInfoSave;
  assert.strictEqual(oi.serviceSeq, 2002728);
  assert.strictEqual(oi.blockName, 'DataBlock2');
  assert.deepStrictEqual(oi.steps.map(s => s.sp), ['EVDM_SPDSpecOrderInfoCheck','EVDM_SPDSpecOrderInfoSave']);
  assert.strictEqual(MGMT_CHAINS.itemSave.serviceSeq, 2002732);
  assert.deepStrictEqual(MGMT_CHAINS.structureDelete.steps.map(s => [s.sp, s.input]),
    [['EVDM_SPDSpecStructureDCheck','original'], ['EVDM_SPDSpecStructureSave','previous']]);
  assert.strictEqual(MGMT_CHAINS.structureDelete.serviceSeq, 2002727);
  assert.strictEqual(MGMT_CHAINS.commentSave.steps.length, 1);
});
// ★컨트롤러 확정 정정(2026-08-03): structureDelete.lock.fields는 Evdm_TPDSpecD 실컬럼 4종
// (SpecGroupSerl/ControlNo/ManageCode/SpecDetailName) — SpecGroupName은 그 테이블에 없다(T3 대칭).
test('structureDelete 락 필드 — 실컬럼 4종 (SpecGroupName 아님, T3 _lock 스냅샷과 대칭)', () => {
  assert.strictEqual(MGMT_CHAINS.structureDelete.lock.mode, 'fields');
  assert.deepStrictEqual(MGMT_CHAINS.structureDelete.lock.fields, ['SpecGroupSerl','ControlNo','ManageCode','SpecDetailName']);
});
test('게이트 — 미설정/true 아닌 값 전부 차단', () => {
  delete process.env.BOMHUB_MGMT_WRITE_ENABLED;
  assert.strictEqual(isMgmtWriteEnabled(), false);
  process.env.BOMHUB_MGMT_WRITE_ENABLED = '1';
  assert.strictEqual(isMgmtWriteEnabled(), false);
  process.env.BOMHUB_MGMT_WRITE_ENABLED = 'true';
  assert.strictEqual(isMgmtWriteEnabled(), true);
  delete process.env.BOMHUB_MGMT_WRITE_ENABLED;
});
test('게이트 OFF면 execMgmtChain이 DB 도달 전 거부', async () => {
  delete process.env.BOMHUB_MGMT_WRITE_ENABLED;
  const r = await execMgmtChain(null, 'orderInfoSave', [{ WorkingTag: 'U' }], 603);
  assert.deepStrictEqual({ ok: r.ok, code: r.code }, { ok: false, code: 'GATE_OFF' });
});
test('in-flight 락 — 이중 획득 거부·해제 후 재획득', () => {
  assert.strictEqual(tryAcquireMgmtLock(), true);
  assert.strictEqual(tryAcquireMgmtLock(), false);
  releaseMgmtLock();
  assert.strictEqual(tryAcquireMgmtLock(), true);
  releaseMgmtLock();
});
test('_compareLock lastdt — ms 단위 동등성, null/결측=충돌', () => {
  const cur = { LastDateTime: new Date('2026-01-01T00:00:00.000Z') };
  assert.strictEqual(_compareLock('lastdt', { LastDateTime: '2026-01-01T00:00:00.000Z' }, cur, []), true);
  assert.strictEqual(_compareLock('lastdt', { LastDateTime: '2026-01-01T00:00:01.000Z' }, cur, []), false);
  assert.strictEqual(_compareLock('lastdt', { LastDateTime: null }, { LastDateTime: null }, []), true); // 양쪽 null=일치
  assert.strictEqual(_compareLock('lastdt', { LastDateTime: '2026-01-01T00:00:00.000Z' }, null, []), false); // 행 소멸=충돌
});
test('_compareLock fields — 문자열 정규화 비교', () => {
  const snap = { ControlNo: 'C1', ManageCode: '7' };
  assert.strictEqual(_compareLock('fields', snap, { ControlNo: 'C1', ManageCode: 7 }, ['ControlNo','ManageCode']), true);
  assert.strictEqual(_compareLock('fields', snap, { ControlNo: 'C2', ManageCode: 7 }, ['ControlNo','ManageCode']), false);
});
test('허용 WorkingTag 위반 거부', async () => {
  process.env.BOMHUB_MGMT_WRITE_ENABLED = 'true';
  const r = await execMgmtChain(null, 'itemSave', [{ WorkingTag: 'D' }], 603); // itemSave는 U만
  assert.deepStrictEqual({ ok: r.ok, code: r.code }, { ok: false, code: 'BAD_TAG' });
  delete process.env.BOMHUB_MGMT_WRITE_ENABLED;
});
