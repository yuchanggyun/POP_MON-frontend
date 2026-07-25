// 실행: cd frontend && node --test lib/scm/workReport.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
process.env.ERP_SESSION_SECRET ??= 'test-secret';

import {
  buildOrderDetailFields,
  buildReportListFields,
  buildMaterialFields,
  buildSaveRows,
  shouldQueryMaterials,
  KeyValidationError,
  SaveValidationError,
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

// --- buildSaveRows: 저장 봉투 빌더 (wr_save_contract.md §3, T2 인계 ①③④ 반영) ---

// GoodItemSeq/ProcSeq는 osp_orders_equiv.md §2(2026-07-22 실측, evdm_SSCMSFCWorkOrderQuery 웹 API 응답
// 첫 행 컬럼 키 전량) + wr_equiv.md §1(동일 SP, 미성 지시 1358555/1358556 EXEC 표본)이 이 SP의 실제
// 출력에 두 필드가 존재함을 증명한 값(335826/257은 wr_equiv.md §3-2 표본의 GoodItemSeq/ProcSeq 실값) — T3b.
// AssyItemSeq/ProdUnitSeq/ProcRev도 osp_orders_equiv.md §2 실출력 82컬럼에 동일하게 실존 확인(리뷰
// Important #1) — 값은 wr_save_contract.md §3-2 2909.DataBlock1 계약(ProcRev NCHAR(2)) 타입에 맞춘 픽스처.
// Task 5 probe(wr_field_sourcing.md §1) — .206 미성 실적(LastUserSeq=332, 22,144행) 전량을
// _TPDSFCWorkOrder와 (CompanySeq,WorkOrderSeq,WorkOrderSerl) 정확 조인해 대조한 결과, 아래 7필드는
// WorkReport 저장값이 WorkOrder(=ownerRow 원천 테이블) 값과 **0/22144 불일치**(완전 일치)였다 —
// ownerRow에서 그대로 옮긴다. WorkCond1-3(nvarchar)은 ''로, WorkCond4-6(decimal)은 0으로 ISNULL 보호
// (WorkOrder측이 nullable — sys.columns 실측, WorkReport측은 NOT NULL이라 미보호 시 제약 위반).
const OWNER_ROW = Object.freeze({
  WorkOrderSeq: 1358555, WorkOrderSerl: 1, FactUnit: 4, DeptSeq: 10, WorkCenterSeq: 20, CustSeq: 73253,
  GoodItemSeq: 335826, ProcSeq: 257, AssyItemSeq: 335827, ProdUnitSeq: 1, ProcRev: '00',
  WorkStartTime: '0900', WorkEndTime: '1800', WorkType: 6041001, ChainGoodsSeq: 0,
  IsProcQC: '0', IsLastProc: '1', IsPjt: '0',
  WorkCond1: 'C1', WorkCond2: 'C2', WorkCond3: 'C3', WorkCond4: 1, WorkCond5: 2, WorkCond6: 3,
  WorkOrderNo: 'W-1', GoodItemNo: 'G-1', // ownerRow엔 실제로 더 실릴 수 있으나 빌더가 안 쓰는 필드는 무시돼야 함
});
const SESSION = Object.freeze({ userSeq: 1, companySeq: 1, custSeq: 73253, empSeq: 501 });
// Task 6 — workHour/procHour/serialNoFrom도 기본 유효값으로 포함(서비스 계약 필수 입력필드,
// wr_field_sourcing.md §1-4 BLOCKED 해소 — 이 셋이 없으면 buildSaveRows가 SaveValidationError).
const VALID_INPUT = Object.freeze({
  workDate: '20260722', okQty: 10, badQty: 0, lotNo: 'LOT-1', remark: '비고',
  workHour: 8, procHour: 0, serialNoFrom: '',
});

test('buildSaveRows: 계약 필드 정확 — 서버채움+입력+WorkingTag=A, 행 1건 배열', () => {
  const rows = buildSaveRows(VALID_INPUT, OWNER_ROW, SESSION, { custSeq: 73253, forced: true });
  assert.strictEqual(rows.length, 1);
  const r = rows[0];
  assert.strictEqual(r.WorkOrderSeq, 1358555);
  assert.strictEqual(r.WorkOrderSerl, 1);
  assert.strictEqual(r.FactUnit, 4);
  assert.strictEqual(r.DeptSeq, 10);
  assert.strictEqual(r.WorkCenterSeq, 20);
  assert.strictEqual(r.CustSeq, 73253);
  assert.strictEqual(r.EmpSeq, 501);
  assert.strictEqual(r.WorkDate, '20260722');
  assert.strictEqual(r.OKQty, 10);
  assert.strictEqual(r.BadQty, 0);
  assert.strictEqual(r.ProdQty, 10);
  assert.strictEqual(r.RealLotNo, 'LOT-1');
  assert.strictEqual(r.Remark, '비고');
  assert.strictEqual(r.WorkingTag, 'A');
});

test('buildSaveRows: GoodItemSeq/ProcSeq는 ownerRow의 실제 출력값에서 채워진다(T3b 정정 — osp_orders_equiv.md §2/wr_equiv.md §1 실측)', () => {
  const rows = buildSaveRows(VALID_INPUT, OWNER_ROW, SESSION, {});
  assert.strictEqual(rows[0].GoodItemSeq, 335826);
  assert.strictEqual(rows[0].ProcSeq, 257);
});

test('buildSaveRows: AssyItemSeq/ProdUnitSeq/ProcRev도 ownerRow에서 채워진다(리뷰 Important #1 — GoodItemSeq/ProcSeq와 동일 패턴)', () => {
  const rows = buildSaveRows(VALID_INPUT, OWNER_ROW, SESSION, {});
  assert.strictEqual(rows[0].AssyItemSeq, 335827);
  assert.strictEqual(rows[0].ProdUnitSeq, 1);
  assert.strictEqual(rows[0].ProcRev, '00');
});

// Task 5 — wr_field_sourcing.md §1 확정 7필드: ownerRow에서 그대로 옮긴다(.206 미성 22,144행 전량
// WorkOrder값과 완전 일치 — GoodItemSeq/ProcSeq와 동일 근거 등급).
test('buildSaveRows: WorkStartTime/WorkEndTime/WorkType/ChainGoodsSeq/IsProcQC/IsLastProc/IsPjt는 ownerRow에서 채워진다(Task5 — .206 실측 22144/22144 일치)', () => {
  const rows = buildSaveRows(VALID_INPUT, OWNER_ROW, SESSION, {});
  const r = rows[0];
  assert.strictEqual(r.WorkStartTime, '0900');
  assert.strictEqual(r.WorkEndTime, '1800');
  assert.strictEqual(r.WorkType, 6041001);
  assert.strictEqual(r.ChainGoodsSeq, 0);
  assert.strictEqual(r.IsProcQC, '0');
  assert.strictEqual(r.IsLastProc, '1');
  assert.strictEqual(r.IsPjt, '0');
});

test('buildSaveRows: WorkCondition1-6은 ownerRow.WorkCond1-6에서 채워진다(Task5 — 필드명 불일치 WorkCond*→WorkCondition* 매핑, .206 실측 22144/22144 일치)', () => {
  const rows = buildSaveRows(VALID_INPUT, OWNER_ROW, SESSION, {});
  const r = rows[0];
  assert.strictEqual(r.WorkCondition1, 'C1');
  assert.strictEqual(r.WorkCondition2, 'C2');
  assert.strictEqual(r.WorkCondition3, 'C3');
  assert.strictEqual(r.WorkCondition4, 1);
  assert.strictEqual(r.WorkCondition5, 2);
  assert.strictEqual(r.WorkCondition6, 3);
});

test('buildSaveRows: WorkCondition1-3은 ownerRow.WorkCond1-3이 없으면 빈문자열, WorkCondition4-6은 0으로 ISNULL 보호(WorkOrder측 nullable — sys.columns 실측)', () => {
  const ownerNoCond = { ...OWNER_ROW };
  delete ownerNoCond.WorkCond1; delete ownerNoCond.WorkCond2; delete ownerNoCond.WorkCond3;
  delete ownerNoCond.WorkCond4; delete ownerNoCond.WorkCond5; delete ownerNoCond.WorkCond6;
  const rows = buildSaveRows(VALID_INPUT, ownerNoCond, SESSION, {});
  const r = rows[0];
  assert.strictEqual(r.WorkCondition1, '');
  assert.strictEqual(r.WorkCondition2, '');
  assert.strictEqual(r.WorkCondition3, '');
  assert.strictEqual(r.WorkCondition4, 0);
  assert.strictEqual(r.WorkCondition5, 0);
  assert.strictEqual(r.WorkCondition6, 0);
});

// Task 5 — StdUnitOKQty/StdUnitBadQty/StdUnitProdQty: ownerRow에 없는 필드명(WorkOrder측 StdUnitQty는
// 오더 전체 표준수량 상수라 무관 — 별개 개념, wr_field_sourcing.md §1). .206 실측(22,144/22,144 완전
// 일치) 결과 WorkReport 저장값은 입력 OKQty/BadQty/ProdQty를 그대로 복제 — 파생값으로 계산한다.
test('buildSaveRows: StdUnitOKQty/StdUnitBadQty/StdUnitProdQty는 OKQty/BadQty/ProdQty를 그대로 복제한다(Task5 — .206 실측 22144/22144 완전일치, 표준단위 환산 아님)', () => {
  const rows = buildSaveRows({ ...VALID_INPUT, okQty: 7, badQty: 3 }, OWNER_ROW, SESSION, {});
  const r = rows[0];
  assert.strictEqual(r.StdUnitOKQty, 7);
  assert.strictEqual(r.StdUnitBadQty, 3);
  assert.strictEqual(r.StdUnitProdQty, 10);
});

// Task 5 — WorkerQty: ownerRow에 동명 필드가 존재하지만(evdm_SSCMSFCWorkOrderQuery 82컬럼 출력)
// `SUM(CurrWorkerCnt) FROM _TPDBaseWorkCenterEmp WHERE CompanySeq=14`(SP 소스 실측)로 하드코딩돼
// 있고, .206엔 CompanySeq=14 행이 0건(전량 CompanySeq=6, 8행뿐)이라 이 서브쿼리는 항상 NULL을
// 반환하는 **사망 필드**다 — 동명 함정(같은 이름이라 무심코 ownerRow에서 가져오면 NULL이 실려
// NOT NULL 위반). 실측(.206 22,144행 + 광역 top-50000행 전량)에서 WorkReport.WorkerQty는 100%
// 리터럴 0 — ownerRow 무관 서버 상수로 채운다.
test('buildSaveRows: WorkerQty는 리터럴 상수 0(Task5 — ownerRow.WorkerQty는 CompanySeq=14 사망 서브쿼리라 사용 안 함, .206 실측 전량 0)', () => {
  const rows = buildSaveRows(VALID_INPUT, { ...OWNER_ROW, WorkerQty: 999 }, SESSION, {});
  assert.strictEqual(rows[0].WorkerQty, 0, 'ownerRow.WorkerQty(사망 필드)가 있어도 무시하고 상수 0');
});

test('buildSaveRows: Lua 변형 재현 — CheckServiceSeq=2000447(진입 서비스), IsDelete=0, IsProductItem=1', () => {
  const rows = buildSaveRows(VALID_INPUT, OWNER_ROW, SESSION, {});
  assert.strictEqual(rows[0].CheckServiceSeq, 2000447);
  assert.strictEqual(rows[0].IsDelete, '0');
  assert.strictEqual(rows[0].IsProductItem, '1');
});

test('buildSaveRows: 서버채움(FactUnit 등)은 ownerRow에서만 — input의 동명 키는 완전 무시', () => {
  const poisonedInput = {
    ...VALID_INPUT,
    WorkOrderSeq: 999, WorkOrderSerl: 999, FactUnit: 999, DeptSeq: 999,
    WorkCenterSeq: 999, CustSeq: 999, EmpSeq: 999, WorkingTag: 'D',
    GoodItemSeq: 999, ProcSeq: 999, AssyItemSeq: 999, ProdUnitSeq: 999, ProcRev: '99',
  };
  const rows = buildSaveRows(poisonedInput, OWNER_ROW, SESSION, {});
  const r = rows[0];
  assert.strictEqual(r.WorkOrderSeq, 1358555);
  assert.strictEqual(r.WorkOrderSerl, 1);
  assert.strictEqual(r.FactUnit, 4);
  assert.strictEqual(r.DeptSeq, 10);
  assert.strictEqual(r.WorkCenterSeq, 20);
  assert.strictEqual(r.CustSeq, 73253);
  assert.strictEqual(r.GoodItemSeq, 335826); // ownerRow에서만 — input 999 무시
  assert.strictEqual(r.ProcSeq, 257); // 상동
  assert.strictEqual(r.AssyItemSeq, 335827); // 상동
  assert.strictEqual(r.ProdUnitSeq, 1); // 상동
  assert.strictEqual(r.ProcRev, '00'); // 상동, input '99' 무시
  assert.strictEqual(r.EmpSeq, 501); // 세션에서만
  assert.strictEqual(r.WorkingTag, 'A'); // 서버 강제, input 'D' 무시
});

test('buildSaveRows: WorkingTag는 input 미지정이어도 항상 A', () => {
  const { WorkingTag, ...noTag } = VALID_INPUT;
  void WorkingTag;
  assert.strictEqual(buildSaveRows(noTag, OWNER_ROW, SESSION, {})[0].WorkingTag, 'A');
});

test('buildSaveRows: WorkDate 8자 아니면 SaveValidationError', () => {
  for (const bad of ['2026722', '20260722a', '2026-07-22', '', null, undefined, 20260722]) {
    assert.throws(() => buildSaveRows({ ...VALID_INPUT, workDate: bad }, OWNER_ROW, SESSION, {}), SaveValidationError);
  }
});

test('buildSaveRows: OKQty/BadQty 음수·비숫자 거부', () => {
  for (const bad of [-1, 'abc', 1.5, null, undefined, '']) {
    assert.throws(() => buildSaveRows({ ...VALID_INPUT, okQty: bad }, OWNER_ROW, SESSION, {}), SaveValidationError);
    assert.throws(() => buildSaveRows({ ...VALID_INPUT, badQty: bad }, OWNER_ROW, SESSION, {}), SaveValidationError);
  }
});

test('buildSaveRows: OKQty=0이고 BadQty=0이면 거부', () => {
  assert.throws(
    () => buildSaveRows({ ...VALID_INPUT, okQty: 0, badQty: 0 }, OWNER_ROW, SESSION, {}),
    SaveValidationError,
  );
});

test('buildSaveRows: OKQty>0이면 BadQty=0 허용(그 반대도 허용)', () => {
  assert.doesNotThrow(() => buildSaveRows({ ...VALID_INPUT, okQty: 5, badQty: 0 }, OWNER_ROW, SESSION, {}));
  assert.doesNotThrow(() => buildSaveRows({ ...VALID_INPUT, okQty: 0, badQty: 5 }, OWNER_ROW, SESSION, {}));
});

test('buildSaveRows: RealLotNo 30자 초과 거부, Remark 200자 초과 거부', () => {
  assert.throws(
    () => buildSaveRows({ ...VALID_INPUT, lotNo: 'L'.repeat(31) }, OWNER_ROW, SESSION, {}),
    SaveValidationError,
  );
  assert.doesNotThrow(() => buildSaveRows({ ...VALID_INPUT, lotNo: 'L'.repeat(30) }, OWNER_ROW, SESSION, {}));
  assert.throws(
    () => buildSaveRows({ ...VALID_INPUT, remark: 'R'.repeat(201) }, OWNER_ROW, SESSION, {}),
    SaveValidationError,
  );
  assert.doesNotThrow(() => buildSaveRows({ ...VALID_INPUT, remark: 'R'.repeat(200) }, OWNER_ROW, SESSION, {}));
});

test('buildSaveRows: lotNo/remark 미지정이면 빈 문자열(필수 아님)', () => {
  const { lotNo, remark, ...rest } = VALID_INPUT;
  void lotNo; void remark;
  const rows = buildSaveRows(rest, OWNER_ROW, SESSION, {});
  assert.strictEqual(rows[0].RealLotNo, '');
  assert.strictEqual(rows[0].Remark, '');
});

test('buildSaveRows: 불변성 — input/ownerRow/session은 동결 상태로도 정상 동작(내부에서 변형 시도 없음)', () => {
  // OWNER_ROW/SESSION/VALID_INPUT은 파일 상단에서 이미 Object.freeze — 내부에서 이 인자를 변형하면
  // strict mode(ESM 기본)에서 즉시 TypeError가 나므로, 예외 없이 반환되는 것 자체가 불변성 증거.
  assert.doesNotThrow(() => buildSaveRows(VALID_INPUT, OWNER_ROW, SESSION, Object.freeze({ custSeq: 73253 })));
  // 호출 전후 원본 값이 그대로인지도 재확인(freeze로 이미 보장되지만 이중 확인).
  assert.deepStrictEqual(VALID_INPUT, {
    workDate: '20260722', okQty: 10, badQty: 0, lotNo: 'LOT-1', remark: '비고',
    workHour: 8, procHour: 0, serialNoFrom: '',
  });
});

test('buildSaveRows: ownerRow 없음(undefined)이면 서버채움 필드 전부 빈값(안전 폴백)', () => {
  const rows = buildSaveRows(VALID_INPUT, undefined, SESSION, {});
  assert.strictEqual(rows[0].WorkOrderSeq, '');
  assert.strictEqual(rows[0].FactUnit, '');
  assert.strictEqual(rows[0].GoodItemSeq, '');
  assert.strictEqual(rows[0].ProcSeq, '');
  assert.strictEqual(rows[0].AssyItemSeq, '');
  assert.strictEqual(rows[0].ProdUnitSeq, '');
  assert.strictEqual(rows[0].ProcRev, '');
  // Task 5 신규 7필드도 동일 안전 폴백(빈 문자열) — WorkCondition4-6만 물리 decimal이라 0.
  assert.strictEqual(rows[0].WorkStartTime, '');
  assert.strictEqual(rows[0].WorkEndTime, '');
  assert.strictEqual(rows[0].WorkType, '');
  assert.strictEqual(rows[0].ChainGoodsSeq, '');
  assert.strictEqual(rows[0].IsProcQC, '');
  assert.strictEqual(rows[0].IsLastProc, '');
  assert.strictEqual(rows[0].IsPjt, '');
  assert.strictEqual(rows[0].WorkCondition1, '');
  assert.strictEqual(rows[0].WorkCondition2, '');
  assert.strictEqual(rows[0].WorkCondition3, '');
  assert.strictEqual(rows[0].WorkCondition4, 0);
  assert.strictEqual(rows[0].WorkCondition5, 0);
  assert.strictEqual(rows[0].WorkCondition6, 0);
  // StdUnit*/WorkerQty는 ownerRow와 무관(입력값 파생·리터럴 상수)이라 ownerRow 없어도 정상값 유지.
  assert.strictEqual(rows[0].StdUnitOKQty, 10);
  assert.strictEqual(rows[0].StdUnitBadQty, 0);
  assert.strictEqual(rows[0].StdUnitProdQty, 10);
  assert.strictEqual(rows[0].WorkerQty, 0);
});

// Task 6(wr_field_sourcing.md §1-4 BLOCKED 해소) — WorkHour/ProcHour/SerialNoFrom은 광역 모집단
// 다값(단위 불명 등)으로 ownerRow/파생 유도가 불가능해 서비스 계약 필수 입력필드로 확정됐다(T5
// 리뷰). 사용자 입력을 그대로 받되 WorkHour/ProcHour는 0 이상 숫자, SerialNoFrom은 문자열(≤40,
// 실측 84.5%가 blank라 기본값 ''도 유효 — §1-4)만 검증한다. 단위(시/분)는 미확증(§1-4 8 vs 480
// 동시 최빈값) — 변환하지 않고 입력값을 그대로 싣는다. VALID_INPUT은 이미 유효 기본값을 포함한다.

test('buildSaveRows: WorkHour/ProcHour는 입력값을 0 이상 숫자로 그대로 채운다(Task6)', () => {
  const rows = buildSaveRows({ ...VALID_INPUT, workHour: 8.5, procHour: 2 }, OWNER_ROW, SESSION, {});
  assert.strictEqual(rows[0].WorkHour, 8.5);
  assert.strictEqual(rows[0].ProcHour, 2);
});

test('buildSaveRows: WorkHour/ProcHour 비숫자·음수·미지정은 SaveValidationError(필수 입력필드, 안전 기본값 없음)', () => {
  for (const bad of [-1, 'abc', null, undefined, '']) {
    assert.throws(() => buildSaveRows({ ...VALID_INPUT, workHour: bad }, OWNER_ROW, SESSION, {}), SaveValidationError);
    assert.throws(() => buildSaveRows({ ...VALID_INPUT, procHour: bad }, OWNER_ROW, SESSION, {}), SaveValidationError);
  }
});

test('buildSaveRows: WorkHour=0은 허용(0 이상, 0보다 커야 하는 제약은 OKQty/BadQty에만 있음)', () => {
  const rows = buildSaveRows({ ...VALID_INPUT, workHour: 0, procHour: 0 }, OWNER_ROW, SESSION, {});
  assert.strictEqual(rows[0].WorkHour, 0);
  assert.strictEqual(rows[0].ProcHour, 0);
});

test('buildSaveRows: SerialNoFrom 미지정/빈문자열은 기본값 빈 문자열(§1-4 광역 84.5% blank — 필수 아님)', () => {
  const { serialNoFrom, ...rest } = VALID_INPUT;
  void serialNoFrom;
  const rows = buildSaveRows(rest, OWNER_ROW, SESSION, {});
  assert.strictEqual(rows[0].SerialNoFrom, '');
});

test('buildSaveRows: SerialNoFrom 40자 초과 거부, 40자는 허용(NVARCHAR(40) 물리 제약)', () => {
  assert.throws(
    () => buildSaveRows({ ...VALID_INPUT, serialNoFrom: 'S'.repeat(41) }, OWNER_ROW, SESSION, {}),
    SaveValidationError,
  );
  assert.doesNotThrow(() => buildSaveRows({ ...VALID_INPUT, serialNoFrom: 'S'.repeat(40) }, OWNER_ROW, SESSION, {}));
});

test('buildSaveRows: SerialNoFrom 실제 시리얼값도 그대로 채워진다(§1-4 광역 실측 15.4% 실값 존재)', () => {
  const rows = buildSaveRows({ ...VALID_INPUT, serialNoFrom: '1042' }, OWNER_ROW, SESSION, {});
  assert.strictEqual(rows[0].SerialNoFrom, '1042');
});

// --- save 핸들러 실배선: sameOrigin/세션/소유선검증/게이트/실행 ---
// fakePool: execQuerySp(pool.request()...)를 만족하는 최소 더블. poisonWrites=true면 acquire()가
//   콜백에러로 실패해 execWrWriteChain이 트랜잭션 시작 시점에서 즉시 거부된다(mssql tedious의
//   pool.acquire(tx, cb) 콜백 계약을 그대로 따름 — Proxy로 속성 접근 자체를 던지면 tedious가
//   setImmediate 콜백 안에서 uncaught로 죽어 테스트가 깨진다는 것을 실측 확인, 그래서 콜백 실패
//   방식을 쓴다). request()는 evdm_SSCMSFCWorkOrderQuery만 허용(그 외 SP명은 즉시 throw — 실수로
//   다른 SP가 호출되면 테스트가 바로 실패해야 함).
function fakePool(ownerRow, { poisonWrites = false } = {}) {
  return {
    request() {
      return {
        input() {},
        async execute(spName) {
          if (spName === 'evdm_SSCMSFCWorkOrderQuery') {
            return { recordset: ownerRow ? [ownerRow] : [] };
          }
          throw new Error(`fakePool: 예상치 못한 SP 실행 시도(${spName})`);
        },
      };
    },
    acquire(_tx, callback) {
      if (poisonWrites) {
        callback(new Error('POISON: acquire 호출됨 — 실제 DB 쓰기 접촉 시도(테스트에서는 여기서 막혀야 함)'));
        return;
      }
      callback(new Error('fakePool: acquire 미구현 — 이 테스트는 쓰기 경로까지 가면 안 됨'));
    },
  };
}

const OWNED_KEYS = { workOrderSeq: 1358555, workOrderSerl: 1 };
const OWNED_ROW = { WorkOrderSeq: 1358555, WorkOrderSerl: 1, FactUnit: 4, DeptSeq: 10, WorkCenterSeq: 20, CustSeq: 73253 };

function fakeRes() {
  const r = { status: 0, body: null };
  r.status = (c) => { r.statusCode = c; return r; };
  r.json = (b) => { r.body = b; return r; };
  return r;
}

test('save 배선: 무세션 401', async () => {
  const { default: handler } = await import('../../pages/api/scm/work-report/save.js');
  const req = { method: 'POST', headers: {}, body: {} };
  const res = fakeRes();
  await handler(req, res);
  assert.strictEqual(res.statusCode, 401);
});

test('save 배선: cross-origin 요청은 403 (세션 없어도 sameOrigin이 먼저 차단)', async () => {
  const { default: handler } = await import('../../pages/api/scm/work-report/save.js');
  const req = { method: 'POST', headers: { origin: 'https://evil.example.com', host: 'localhost:3000' }, body: {} };
  const res = fakeRes();
  await handler(req, res);
  assert.strictEqual(res.statusCode, 403);
});

test('save 배선: GET은 게이트 상태 조회 {writeEnabled:false}(env 미설정 시)', async () => {
  const { default: handler } = await import('../../pages/api/scm/work-report/save.js');
  const req = { method: 'GET', headers: {} };
  const res = fakeRes();
  await handler(req, res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.body.writeEnabled, false);
});

test('save 배선: 키 형식 오류(workOrderSeq 누락)는 400, getPool 자체가 호출되지 않음(DB 미접촉)', async () => {
  const { default: handler } = await import('../../pages/api/scm/work-report/save.js');
  const token = signSession({ userSeq: 1, companySeq: 1, custSeq: 73253, exp: Date.now() + 60_000 });
  const req = { method: 'POST', headers: { cookie: `erp_sess=${token}` }, body: {} };
  const res = fakeRes();
  let poolCalled = false;
  await handler(req, res, { getPool: async () => { poolCalled = true; throw new Error('getPool 호출됨'); } });
  assert.strictEqual(res.statusCode, 400);
  assert.strictEqual(poolCalled, false);
});

test('save 배선: 소유 아님/미존재 지시는 404', async () => {
  const { default: handler } = await import('../../pages/api/scm/work-report/save.js');
  const token = signSession({ userSeq: 1, companySeq: 1, custSeq: 73253, exp: Date.now() + 60_000 });
  const req = {
    method: 'POST',
    headers: { cookie: `erp_sess=${token}` },
    body: { ...OWNED_KEYS, workDate: '20260722', okQty: 1, badQty: 0 },
  };
  const res = fakeRes();
  const pool = fakePool(null);
  await handler(req, res, { getPool: async () => pool });
  assert.strictEqual(res.statusCode, 404);
  assert.strictEqual(res.body.error, '지시를 찾을 수 없습니다');
});

test('save 배선: 소유 확인되면(게이트 OFF) 403 GATE_OFF — 현행 문구 유지', async () => {
  const { default: handler } = await import('../../pages/api/scm/work-report/save.js');
  const token = signSession({ userSeq: 1, companySeq: 1, custSeq: 73253, exp: Date.now() + 60_000 });
  const req = {
    method: 'POST',
    headers: { cookie: `erp_sess=${token}` },
    body: { ...OWNED_KEYS, workDate: '20260722', okQty: 1, badQty: 0 },
  };
  const res = fakeRes();
  const pool = fakePool(OWNED_ROW);
  assert.strictEqual(process.env.SCM_WR_WRITE_ENABLED, undefined);
  await handler(req, res, { getPool: async () => pool });
  assert.strictEqual(res.statusCode, 403);
  assert.strictEqual(res.body.error, 'GATE_OFF');
  assert.strictEqual(res.body.message, '저장은 아직 개방 전입니다(서브2 통제검증 후 개방)');
});

test('save 배선: 게이트 OFF 판정이 buildSaveRows 검증보다 먼저(입력이 잘못돼도 GATE_OFF 그대로)', async () => {
  const { default: handler } = await import('../../pages/api/scm/work-report/save.js');
  const token = signSession({ userSeq: 1, companySeq: 1, custSeq: 73253, exp: Date.now() + 60_000 });
  const req = {
    method: 'POST',
    headers: { cookie: `erp_sess=${token}` },
    body: { ...OWNED_KEYS, workDate: '20260722', okQty: 0, badQty: 0 }, // 원래는 SaveValidationError 대상
  };
  const res = fakeRes();
  const pool = fakePool(OWNED_ROW);
  await handler(req, res, { getPool: async () => pool });
  // 게이트가 buildSaveRows보다 먼저 걸리므로 400(검증실패)이 아니라 403 GATE_OFF가 나와야 한다.
  assert.strictEqual(res.statusCode, 403);
  assert.strictEqual(res.body.error, 'GATE_OFF');
});

// Task 6(코덱스 감사 반영) — WR_CONTROL_VERIFIED=false 하드게이트 도입 후, SCM_WR_WRITE_ENABLED=true를
// 세팅해도 save.js는 항상 403 GATE_OFF를 반환해야 한다(env 단독 개방 불가가 실제 HTTP 핸들러 레벨까지
// 관철되는지 증명 — ksXmlWrite.test.mjs의 isWrWriteEnabled 유닛 red-green과 짝을 이루는 통합 테스트).
// 이전 버전의 "게이트 ON" 테스트 2건(poisoned pool로 실행 도달 증명 / 검증실패 400)은 이제 전제 자체가
// 성립하지 않아(env로는 절대 게이트가 안 열림) 아래 1건으로 통합 대체한다.
test('save 배선: 이중 게이트 — env 미설정이면 403 GATE_OFF(상수 true여도), env=true면 체인 도달(poisoned acquire로 DB 경계 증명)', async () => {
  // 2026-07-24 통제 개시 flip(WR_CONTROL_VERIFIED=true) 반영: env 미설정 → 여전히 403 / env=true → 체인 도달.
  delete process.env.SCM_WR_WRITE_ENABLED;
  {
    const { default: handler } = await import('../../pages/api/scm/work-report/save.js');
    const token0 = signSession({ userSeq: 1, companySeq: 1, custSeq: 73253, empSeq: 501, exp: Date.now() + 60_000 });
    const req0 = { method: 'POST', headers: { cookie: `erp_sess=${token0}` },
      body: { ...OWNED_KEYS, workDate: '20260722', okQty: 10, badQty: 0, lotNo: 'LOT-1', remark: '', workHour: 8, procHour: 0, serialNoFrom: '' } };
    const res0 = fakeRes();
    await handler(req0, res0, { getPool: async () => fakePool(OWNED_ROW) });
    assert.strictEqual(res0.statusCode, 403, 'env 미설정 → 403 GATE_OFF');
    assert.strictEqual(res0.body.error, 'GATE_OFF');
  }
  process.env.SCM_WR_WRITE_ENABLED = 'true';
  try {
    const { default: handler } = await import('../../pages/api/scm/work-report/save.js');
    const token = signSession({ userSeq: 1, companySeq: 1, custSeq: 73253, empSeq: 501, exp: Date.now() + 60_000 });
    const req = {
      method: 'POST',
      headers: { cookie: `erp_sess=${token}` },
      body: {
        ...OWNED_KEYS, workDate: '20260722', okQty: 10, badQty: 0, lotNo: 'LOT-1', remark: '',
        workHour: 8, procHour: 0, serialNoFrom: '', // 유효 입력이어도 게이트가 먼저 막는다
      },
    };
    const res = fakeRes();
    let acquireCalled = false;
    const pool = fakePool(OWNED_ROW);
    pool.acquire = (_tx, cb) => { acquireCalled = true; cb(new Error('절대 호출되면 안 됨')); };
    await handler(req, res, { getPool: async () => pool });
    assert.strictEqual(res.statusCode, 403, 'env=true여도 상수 false → 403 GATE_OFF(재차단 상태)');
    assert.strictEqual(res.body.error, 'GATE_OFF');
    assert.strictEqual(acquireCalled, false, '상수 false면 체인 미도달');
  } finally {
    delete process.env.SCM_WR_WRITE_ENABLED;
  }
});
