// 실행: cd frontend && node --test lib/scm/workReport.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
process.env.ERP_SESSION_SECRET ??= 'test-secret';

import {
  buildOrderDetailFields,
  buildReportListFields,
  buildMaterialFields,
  shouldQueryMaterials,
  KeyValidationError,
} from './workReport.mjs';
import { signSession } from '../erp/session.mjs';

const PARTNER = { custSeq: 73253, forced: true };
const INTERNAL = { custSeq: 0, forced: false };

// --- buildOrderDetailFields: evdm_SSCMSFCWorkOrderQuery 키 한정 봉투 (osp_orders_contract.md §2, 25필드) ---

test('order-detail 봉투: 25필드 전량, 키2+CustSeq만 채움 나머지 빈값', () => {
  const f = buildOrderDetailFields({ workOrderSeq: 1358555, workOrderSerl: 1 }, INTERNAL);
  assert.deepStrictEqual(Object.keys(f).sort(), [
    'ChainGoodsSeq', 'CustSeq', 'DeptSeq', 'FactUnit', 'GoodItemName', 'GoodItemNo', 'GoodItemSpec',
    'IsCfm', 'PJTName', 'PJTNo', 'PoNo', 'ProcName', 'ProdPlanNo', 'ProgStatus', 'WHSeq', 'WorkCenterName',
    'WorkCenterSeq', 'WorkDate', 'WorkDateTo', 'WorkOrderDate', 'WorkOrderDateTo', 'WorkOrderNo',
    'WorkOrderSeq', 'WorkOrderSerl', 'WorkType',
  ]);
  assert.strictEqual(Object.keys(f).length, 25);
  assert.strictEqual(f.WorkOrderSeq, 1358555);
  assert.strictEqual(f.WorkOrderSerl, 1);
  assert.strictEqual(f.GoodItemNo, '');
  assert.strictEqual(f.WorkOrderNo, '');
});

test('order-detail: CustSeq는 scope 산출값만', () => {
  const f = buildOrderDetailFields({ workOrderSeq: 1, workOrderSerl: 1 }, PARTNER);
  assert.strictEqual(f.CustSeq, 73253);
});

test('order-detail: 키는 양의 정수만 — 0/음수/문자/누락은 KeyValidationError', () => {
  assert.throws(() => buildOrderDetailFields({ workOrderSeq: 0, workOrderSerl: 1 }, INTERNAL), KeyValidationError);
  assert.throws(() => buildOrderDetailFields({ workOrderSeq: -5, workOrderSerl: 1 }, INTERNAL), KeyValidationError);
  assert.throws(() => buildOrderDetailFields({ workOrderSeq: 'abc', workOrderSerl: 1 }, INTERNAL), KeyValidationError);
  assert.throws(() => buildOrderDetailFields({ workOrderSerl: 1 }, INTERNAL), KeyValidationError);
  assert.throws(() => buildOrderDetailFields({ workOrderSeq: 1.5, workOrderSerl: 1 }, INTERNAL), KeyValidationError);
});

test('order-detail: 문자열 정수는 허용(쿼리스트링 경유)', () => {
  const f = buildOrderDetailFields({ workOrderSeq: '1358555', workOrderSerl: '1' }, INTERNAL);
  assert.strictEqual(f.WorkOrderSeq, 1358555);
  assert.strictEqual(f.WorkOrderSerl, 1);
});

// --- buildMaterialFields: _SPDSFCWorkReportMatQuery 봉투 (wr_contract.md §2, 4필드, CustSeq 없음) ---
// [CRITICAL FIX — wr_equiv.md §3] WorkReportSeq/FactUnit이 항상 빈값이면 SP 실질 필터(A.WorkReportSeq=NULL)가
// 3치논리 UNKNOWN이 되어 항상 0행 — ownerRow(queryOrderDetail 선검증 1행)에서 값을 채워야 한다.

test('materials 봉투: 4필드만, CustSeq 필드 자체가 없음, ownerRow 없으면 빈값(하위호환)', () => {
  const f = buildMaterialFields({ workOrderSeq: 1358555, workOrderSerl: 1 }, undefined, PARTNER);
  assert.deepStrictEqual(Object.keys(f).sort(), ['FactUnit', 'WorkOrderSeq', 'WorkOrderSerl', 'WorkReportSeq']);
  assert.strictEqual(f.WorkOrderSeq, 1358555);
  assert.strictEqual(f.WorkOrderSerl, 1);
  assert.strictEqual(f.WorkReportSeq, '');
  assert.strictEqual(f.FactUnit, '');
});

test('materials 봉투 [red-green]: ownerRow의 WorkReportSeq/FactUnit이 봉투에 실린다', () => {
  const ownerRow = { WorkReportSeq: 472495, FactUnit: 4, CustSeq: 73253 };
  const f = buildMaterialFields({ workOrderSeq: 1358555, workOrderSerl: 1358556 }, ownerRow, PARTNER);
  // RED(수정 전 buildMaterialFields(keys, _scope)이면 이 값은 항상 '' — SP가 항상 0행 반환하는 원인).
  // GREEN(본 수정): ownerRow 필드가 그대로 봉투에 실린다.
  assert.strictEqual(f.WorkReportSeq, 472495);
  assert.strictEqual(f.FactUnit, 4);
  assert.strictEqual(f.WorkOrderSeq, 1358555);
  assert.strictEqual(f.WorkOrderSerl, 1358556);
});

test('materials 봉투: ownerRow에 필드가 없으면(비정상 행) 빈값으로 안전 폴백', () => {
  const f = buildMaterialFields({ workOrderSeq: 1, workOrderSerl: 1 }, {}, INTERNAL);
  assert.strictEqual(f.WorkReportSeq, '');
  assert.strictEqual(f.FactUnit, '');
});

test('materials: 키는 양의 정수만', () => {
  assert.throws(() => buildMaterialFields({ workOrderSeq: 0, workOrderSerl: 1 }, undefined, INTERNAL), KeyValidationError);
  assert.throws(() => buildMaterialFields({ workOrderSeq: 1, workOrderSerl: -1 }, undefined, INTERNAL), KeyValidationError);
});

// --- shouldQueryMaterials: 소유 선검증 분기 순수함수 ---

test('shouldQueryMaterials: 소유 조회 결과 1행 이상이면 true', () => {
  assert.strictEqual(shouldQueryMaterials([{ CustSeq: 73253 }]), true);
});
test('shouldQueryMaterials: 0행이면 false (MatQuery 호출 안 함)', () => {
  assert.strictEqual(shouldQueryMaterials([]), false);
});
test('shouldQueryMaterials: 비정상 입력(null/undefined)은 false — 안전측', () => {
  assert.strictEqual(shouldQueryMaterials(null), false);
  assert.strictEqual(shouldQueryMaterials(undefined), false);
});

// --- buildReportListFields: _SPDSFCWorkReportQuery, 필터는 workOrderNo+dateFr/dateTo만 ---

test('reports 봉투: workOrderNo+WorkDate+WorkDateTo+CustSeq만, 필드명 계약 일치', () => {
  const f = buildReportListFields({ workOrderNo: 'W-1', dateFr: '20260701', dateTo: '20260722' }, INTERNAL);
  assert.deepStrictEqual(Object.keys(f).sort(), ['CustSeq', 'WorkDate', 'WorkDateTo', 'WorkOrderNo']);
  assert.strictEqual(f.WorkDate, '20260701');
  assert.strictEqual(f.WorkDateTo, '20260722');
  assert.strictEqual(f.WorkOrderNo, 'W-1');
});

test('reports: CustSeq는 scope 산출값만', () => {
  assert.strictEqual(buildReportListFields({}, PARTNER).CustSeq, 73253);
});

test('reports: 비정상 날짜/미지정은 빈 문자열(SP 무필터), 크래시 없음', () => {
  const f = buildReportListFields({ dateFr: '2026-07-01' }, INTERNAL);
  assert.strictEqual(f.WorkDate, '');
  assert.strictEqual(f.WorkDateTo, '');
  assert.strictEqual(f.WorkOrderNo, '');
});

// --- save 스텁 핸들러: DB 미접촉, 무세션 401 / 유세션 403 GATE_OFF ---

test('save 스텁: 무세션 401', async () => {
  const { default: handler } = await import('../../pages/api/scm/work-report/save.js');
  const req = { method: 'POST', headers: {} };
  let status = 0; let body = null;
  const res = { status(c) { status = c; return this; }, json(b) { body = b; return this; } };
  await handler(req, res);
  assert.strictEqual(status, 401);
});

test('save 스텁: 세션 있어도 403 GATE_OFF, DB 코드 없음', async () => {
  const { default: handler } = await import('../../pages/api/scm/work-report/save.js');
  const token = signSession({ userSeq: 1, companySeq: 1, custSeq: 73253, exp: Date.now() + 60_000 });
  const req = { method: 'POST', headers: { cookie: `erp_sess=${token}` } };
  let status = 0; let body = null;
  const res = { status(c) { status = c; return this; }, json(b) { body = b; return this; } };
  await handler(req, res);
  assert.strictEqual(status, 403);
  assert.strictEqual(body.error, 'GATE_OFF');
});

test('save 스텁: GET은 게이트 상태 조회 {writeEnabled:false}', async () => {
  const { default: handler } = await import('../../pages/api/scm/work-report/save.js');
  const req = { method: 'GET', headers: {} };
  let status = 0; let body = null;
  const res = { status(c) { status = c; return this; }, json(b) { body = b; return this; } };
  await handler(req, res);
  assert.strictEqual(status, 200);
  assert.strictEqual(body.writeEnabled, false);
});
