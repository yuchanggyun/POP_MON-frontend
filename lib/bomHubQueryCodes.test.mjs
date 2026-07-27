// bomHubQueryCodes 단위 테스트 (node:test)
// 대상: BOMHub 조회(일반/CP/클램프) 통합화면 사업부별 SP 확정 상수 (Task 0.5).
// 근거: docs/superpowers/specs/_discovery/2026-07-26-bomhub-query-sp.md
// 실행: cd frontend && node lib/bomHubQueryCodes.test.mjs  (또는 node --test lib/bomHubQueryCodes.test.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DIVISIONS, DIVISION_SP, ORDER_RESULT_SP,
  pickPbomColumns, PO_STATUS, normalizeFlag, PBOM_GRID_COLS, DEFAULT_GRID_KEYS,
} from './bomHubQueryCodes.mjs';

test('DIVISIONS: 키가 정확히 general/cp/clamp 3종, 순서 고정', () => {
  assert.deepEqual(DIVISIONS.map((d) => d.key), ['general', 'cp', 'clamp']);
});

test('DIVISION_SP: 3개 분할 전부 serviceSeq=2002876 / block=DataBlock2 공유 봉투', () => {
  for (const d of DIVISIONS) {
    const c = DIVISION_SP[d.key];
    assert.ok(c, `${d.key} config 존재해야 함`);
    assert.equal(c.serviceSeq, 2002876, `${d.key}.serviceSeq`);
    assert.equal(c.block, 'DataBlock2', `${d.key}.block`);
  }
});

test('DIVISION_SP: strategy는 direct/web-copy/tbd 중 하나, inputFields는 비지 않은 배열', () => {
  const allowed = new Set(['direct', 'web-copy', 'tbd']);
  for (const d of DIVISIONS) {
    const c = DIVISION_SP[d.key];
    assert.ok(allowed.has(c.strategy), `${d.key}.strategy=${c.strategy}는 허용값이 아님`);
    assert.ok(Array.isArray(c.inputFields) && c.inputFields.length > 0, `${d.key}.inputFields`);
  }
});

test('DIVISION_SP.cp: 원본 직접 화이트리스트 확정 SP, pending 아님', () => {
  const cp = DIVISION_SP.cp;
  assert.equal(cp.sp, 'EVDM_SPDGroupStructure_CP_PBOMQuery');
  assert.equal(cp.strategy, 'direct');
  assert.equal(cp.pending, false);
  assert.deepEqual(cp.inputFields, ['CompanySeq', 'BizUnit', 'SpecSeq', 'SpecSerl', 'OrderInfoSeq']);
});

test('DIVISION_SP.clamp: _WEB 배포+검증 완료 — sp 채워짐·pending=false, 원본/대상명은 그대로 기록됨', () => {
  const clamp = DIVISION_SP.clamp;
  assert.equal(clamp.strategy, 'web-copy');
  assert.equal(clamp.sp, 'EVDM_SPDGroupStructureClampPbomQuery_WEB', '_WEB 배포 완료 — sp가 채워져 호출 가능해야 함');
  assert.equal(clamp.pending, false);
  assert.equal(clamp.sourceSp, 'EVDM_SPDGroupStructureClampPbomQuery');
  assert.equal(clamp.pendingSp, 'EVDM_SPDGroupStructureClampPbomQuery_WEB');
});

test('DIVISION_SP.general: _WEB 배포+검증 완료 — sp 채워짐·pending=false, 원본/대상명은 그대로 기록됨', () => {
  const general = DIVISION_SP.general;
  assert.equal(general.strategy, 'web-copy');
  assert.equal(general.sp, 'evdm_SPDSummarizedEBOMPBOMQuery_WEB', '_WEB 배포 완료 — sp가 채워져 호출 가능해야 함');
  assert.equal(general.pending, false);
  assert.equal(general.sourceSp, 'evdm_SPDSummarizedEBOMPBOMQuery');
  assert.equal(general.pendingSp, 'evdm_SPDSummarizedEBOMPBOMQuery_WEB');
});

test('ORDER_RESULT_SP: 수주실적조회(클램프) 별도 모듈 — serviceSeq=2002728 / block=DataBlock3, direct 확정', () => {
  assert.equal(ORDER_RESULT_SP.serviceSeq, 2002728);
  assert.equal(ORDER_RESULT_SP.block, 'DataBlock3');
  assert.equal(ORDER_RESULT_SP.strategy, 'direct');
  assert.equal(ORDER_RESULT_SP.sp, 'EVDM_SPDSpecOrderInfoResult_AT');
  assert.equal(ORDER_RESULT_SP.pending, false);
  assert.deepEqual(ORDER_RESULT_SP.inputFields, ['CompanySeq', 'BizUnit', 'SpecSeq', 'FDate']);
});

test('재수출: bomHubCodes.mjs 5종이 그대로 동작(불변식 회귀 가드)', () => {
  assert.ok(Array.isArray(PBOM_GRID_COLS) && PBOM_GRID_COLS.length > 0);
  assert.ok(Array.isArray(DEFAULT_GRID_KEYS) && DEFAULT_GRID_KEYS.length > 0);
  assert.ok(Array.isArray(PO_STATUS) && PO_STATUS.length === 6);
  assert.equal(normalizeFlag('1'), true);
  assert.equal(normalizeFlag('0'), false);
  const row = { ItemNo: 'X1', POYn: '1 ', Qty: 3 };
  const out = pickPbomColumns(row);
  assert.equal(out.ItemNo, 'X1');
  assert.equal(out.POYn, true);
});
