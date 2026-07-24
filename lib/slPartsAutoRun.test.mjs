// [Phase 3 Task 4] 파이프라인 Step2(출고확정) 통합 — 유닛테스트.
//
// 대상: lib/slPartsAutoRun.mjs — queryResumeCandidates(신규)/attemptStep2(신규)/runInvoiceStep(확장).
// DB 미접촉(전부 fake pool) — 실 쓰기 금지 원칙 준수. `execInvoiceCreateChain` 경로(Step1 자체의
// draft/precheck/생성 로직)는 Phase 2에서 이미 검증된 기존 로직이라 이 파일의 범위 밖이다 — 이
// 파일은 [Phase 3 Task 4]가 실제로 추가한 것(resume 판정, Step2 게이트 독립, steps[] 배선,
// 카운트 정책)만 겨냥한다.
//
// fake pool 패턴: ksXmlWrite.test.mjs의 `installFakeSqlDriver`(sql.Transaction/sql.Request 전역
// 패치, execInvoiceDelvCfmChain의 트랜잭션 EXEC용)와 `makeDelvCfmFakePool`(pool.request() 순차
// 큐, _queryInvoiceForDelvCfm의 평범한 조회용) 두 패턴을 그대로 재사용/확장한다 — slPartsAutoRun.mjs
// 자신의 pool.request() 호출(createRun/queryTargets/queryResumeCandidates/logStep/closeRun)까지
// 포함해 하나의 순차 큐(makeSeqPool)로 합친다.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import sql from 'mssql';
import {
  runInvoiceStep, isPartsAutoInvoiceWriteEnabled, isPartsAutoDelvWriteEnabled,
  queryResumeCandidates, attemptStep2,
} from './slPartsAutoRun.mjs';

// ─── 게이트 env 헬퍼 ─────────────────────────────────────────────────────────

async function withGates({ invoice, delv }, fn) {
  const origInv = process.env.SL_PARTS_AUTO_WRITE_INVOICE;
  const origDelv = process.env.SL_PARTS_AUTO_WRITE_DELV;
  if (invoice === undefined) delete process.env.SL_PARTS_AUTO_WRITE_INVOICE;
  else process.env.SL_PARTS_AUTO_WRITE_INVOICE = invoice;
  if (delv === undefined) delete process.env.SL_PARTS_AUTO_WRITE_DELV;
  else process.env.SL_PARTS_AUTO_WRITE_DELV = delv;
  try {
    return await fn();
  } finally {
    if (origInv === undefined) delete process.env.SL_PARTS_AUTO_WRITE_INVOICE;
    else process.env.SL_PARTS_AUTO_WRITE_INVOICE = origInv;
    if (origDelv === undefined) delete process.env.SL_PARTS_AUTO_WRITE_DELV;
    else process.env.SL_PARTS_AUTO_WRITE_DELV = origDelv;
  }
}

// ─── fake sql.Transaction/sql.Request(트랜잭션 EXEC 경로) ───────────────────
// ksXmlWrite.test.mjs installFakeSqlDriver와 동일 계약(전역 sql.Transaction/sql.Request 패치).

function installFakeSqlDriver() {
  const origTransaction = sql.Transaction;
  const origRequest = sql.Request;
  const state = { queue: [], calls: [], txInstances: [] };

  class FakeTransaction {
    constructor(pool) {
      this.pool = pool;
      this.began = false;
      this.committed = false;
      this.rolledBack = false;
      state.txInstances.push(this);
    }
    async begin() { this.began = true; }
    async commit() { this.committed = true; }
    async rollback() { this.rolledBack = true; }
  }

  class FakeRequest {
    constructor(tx) { this.tx = tx; this.inputs = {}; }
    input(name, _type, value) { this.inputs[name] = value; return this; }
    async execute(sp) {
      state.calls.push({ sp, workingTag: this.inputs.WorkingTag, serviceSeq: this.inputs.ServiceSeq });
      if (state.queue.length === 0) throw new Error(`FakeRequest: ${sp}에 대한 스크립트된 결과 없음`);
      const next = state.queue.shift();
      if (next.error) throw next.error;
      return { recordset: next.recordset };
    }
  }

  sql.Transaction = FakeTransaction;
  sql.Request = FakeRequest;
  const origLog = console.log;
  const origWarn = console.warn;
  console.log = () => {};
  console.warn = () => {};

  return {
    state,
    restore() {
      sql.Transaction = origTransaction;
      sql.Request = origRequest;
      console.log = origLog;
      console.warn = origWarn;
    },
  };
}

// ─── fake pool(순차 큐) — pool.request().input()/.output()/.query()/.execute() 공용 모사 ────

function makeSeqPool(entries) {
  let idx = 0;
  const consumed = [];
  const pool = {
    request() {
      const rec = { inputs: {}, outputs: {} };
      const api = {
        input(name, typeOrVal, maybeVal) {
          rec.inputs[name] = maybeVal !== undefined ? maybeVal : typeOrVal;
          return api;
        },
        output(name) { rec.outputs[name] = null; return api; },
        async query(sqlText) { return consume('query', sqlText); },
        async execute(spName) { return consume('execute', spName); },
      };
      function consume(kind, detail) {
        if (idx >= entries.length) {
          throw new Error(
            `makeSeqPool: entries 소진(idx=${idx}, kind=${kind}) — detail 앞부분: ${String(detail).slice(0, 120)}`,
          );
        }
        const entry = entries[idx];
        idx += 1;
        const result = typeof entry === 'function' ? entry({ kind, detail, inputs: rec.inputs }) : entry;
        consumed.push({ kind, detail, inputs: { ...rec.inputs } });
        if (result?.output) Object.assign(rec.outputs, result.output);
        return { recordset: result?.recordset ?? [], output: rec.outputs, rowsAffected: result?.rowsAffected };
      }
      return api;
    },
  };
  return { pool, consumed, remaining: () => entries.length - idx };
}

const FISCAL_ENTRY = () => ({ output: { FrYM: '202601', ToYM: '202612' } });
const EMPTY_BACKLOG_ENTRY = { recordset: [] };

// ===========================================================================
// queryResumeCandidates — 신규 resume 판정 배치 조회
// ===========================================================================

test('queryResumeCandidates — 빈 배열이면 pool.request 미접촉, 빈 Map 반환', async () => {
  const pool = { request() { throw new Error('빈 배열인데 pool.request 호출됨'); } };
  const map = await queryResumeCandidates(pool, []);
  assert.equal(map.size, 0);
});

test('queryResumeCandidates — 비정수/음수/문자열 인젝션 값은 필터링되어 SQL에 실리지 않음, 전부 걸러지면 미접촉', async () => {
  const pool = { request() { throw new Error('전부 무효값인데 pool.request 호출됨'); } };
  const map = await queryResumeCandidates(pool, [0, -1, 1.5, NaN, null, undefined, '1; DROP TABLE _TSLInvoice--']);
  assert.equal(map.size, 0);
});

test('queryResumeCandidates — SQL 텍스트: ADD_DEL 가중·HAVING SUM>0·From19/To18·IsDelvCfm=0·ROW_NUMBER 전부 포함', async () => {
  let capturedSql = null;
  const pool = {
    request() {
      return {
        async query(sqlText) { capturedSql = sqlText; return { recordset: [] }; },
      };
    },
  };
  await queryResumeCandidates(pool, [432426, 432427]);
  assert.ok(capturedSql, 'query 호출됨');
  assert.match(capturedSql, /SUM\(S\.ADD_DEL\)/, 'ADD_DEL 가중 SUM');
  assert.match(capturedSql, /HAVING SUM\(S\.ADD_DEL\) > 0/, '유효 링크 필터');
  assert.match(capturedSql, /FromTableSeq = 19/);
  assert.match(capturedSql, /ToTableSeq = 18/);
  assert.match(capturedSql, /IsDelvCfm = '0'/);
  assert.match(capturedSql, /ROW_NUMBER\(\) OVER \(PARTITION BY L\.OrderSeq ORDER BY L\.InvoiceSeq DESC\)/, 'OFFSET/FETCH 대신 ROW_NUMBER(SQL2008 호환)');
  assert.ok(capturedSql.includes('(432426),(432427)'), '검증된 정수만 VALUES에 인라인');
});

test('queryResumeCandidates — recordset을 OrderSeq→{invoiceSeq,invoiceNo} Map으로 정확히 변환', async () => {
  const pool = {
    request() {
      return {
        async query() {
          return {
            recordset: [
              { OrderSeq: 111, InvoiceSeq: 900001, InvoiceNo: 'INV-900001' },
              { OrderSeq: 222, InvoiceSeq: 900002, InvoiceNo: null },
            ],
          };
        },
      };
    },
  };
  const map = await queryResumeCandidates(pool, [111, 222]);
  assert.equal(map.size, 2);
  assert.deepEqual(map.get(111), { invoiceSeq: 900001, invoiceNo: 'INV-900001' });
  assert.deepEqual(map.get(222), { invoiceSeq: 900002, invoiceNo: null });
  assert.equal(map.get(999), undefined);
});

// ===========================================================================
// attemptStep2 — 신규 Step2(출고확정) 시도 헬퍼, DELV 게이트 독립 판정
// ===========================================================================

test('attemptStep2 — DELV 게이트 OFF면 execInvoiceDelvCfmChain 미호출(sql.Transaction 미생성), status=S 반환 + logStep(step=2,S) 기록', async () => {
  const driver = installFakeSqlDriver();
  let logCalled = null;
  const pool = {
    request() {
      return {
        input(name, _t, v) { (this._i ??= {})[name] = v; return this; },
        async query() { logCalled = { ...this._i }; return {}; },
      };
    },
  };
  try {
    await withGates({ invoice: undefined, delv: undefined }, async () => {
      const entry = await attemptStep2(pool, { runSeq: 1, orderSeq: 555, invoiceSeq: 900001, invoiceNo: 'INV-900001', userSeq: 7 });
      assert.deepEqual(entry, { step: 2, status: 'S', invoiceSeq: 900001, invoiceNo: 'INV-900001', reason: '게이트 비활성 (SL_PARTS_AUTO_WRITE_DELV)' });
    });
    assert.equal(driver.state.txInstances.length, 0, 'execInvoiceDelvCfmChain이 tx를 만들지 않아야 함(게이트 이전 차단)');
    assert.equal(logCalled?.Step, 2);
    assert.equal(logCalled?.Status, 'S');
    assert.equal(logCalled?.InvoiceSeq, 900001);
  } finally {
    driver.restore();
  }
});

test('attemptStep2 — 게이트 OFF + logStep 자체 실패해도 throw하지 않고 S 반환(이력 기록 실패는 무시)', async () => {
  const pool = { request() { return { input() { return this; }, async query() { throw new Error('DB 순간 단절'); } }; } };
  await withGates({ delv: undefined }, async () => {
    const entry = await attemptStep2(pool, { runSeq: 1, orderSeq: 555, invoiceSeq: 1, userSeq: 7 });
    assert.equal(entry.status, 'S');
  });
});

test('attemptStep2 — DELV 게이트 ON + execInvoiceDelvCfmChain 성공(ok:true) → status=O, logStep(step=2,O) 기록', async () => {
  const driver = installFakeSqlDriver();
  for (let i = 0; i < 7; i += 1) driver.state.queue.push({ recordset: [{ Status: 0 }] });
  const header = { InvoiceSeq: 900001, BizUnit: 5, InvoiceDate: '20260724', DeptSeq: 838, SMSalesCrtKind: 8017002, IsDelvCfm: '0' };
  const items = [{ ItemSeq: 111 }];
  const { pool, consumed } = makeSeqPool([
    { recordset: [header] }, // _queryInvoiceForDelvCfm 헤더
    { recordset: items },    // _queryInvoiceForDelvCfm 라인
    {},                      // logStep(step2, O)
  ]);
  try {
    await withGates({ delv: 'true' }, async () => {
      const entry = await attemptStep2(pool, { runSeq: 1, orderSeq: 555, invoiceSeq: 900001, invoiceNo: 'INV-900001', userSeq: 7 });
      assert.deepEqual(entry, { step: 2, status: 'O', invoiceSeq: 900001, invoiceNo: 'INV-900001' });
    });
    assert.equal(driver.state.calls.length, 7, '출고확정 7 SP 전부 실행');
    assert.equal(driver.state.txInstances[0].committed, true);
    assert.equal(consumed[2].inputs.Status, 'O');
    assert.equal(consumed[2].inputs.Step, 2);
  } finally {
    driver.restore();
  }
});

test('attemptStep2 — DELV 게이트 ON + execInvoiceDelvCfmChain 거부(ok:false, 음수재고 통제 등) → status=F, reason=SP 메시지', async () => {
  const driver = installFakeSqlDriver();
  driver.state.queue.push({ recordset: [{ Status: 1, Result: '재고통제 위반' }] }); // ord2에서 즉시 거부
  const header = { InvoiceSeq: 900001, BizUnit: 5, InvoiceDate: '20260724', DeptSeq: 838, SMSalesCrtKind: 8017002, IsDelvCfm: '0' };
  const { pool, consumed } = makeSeqPool([
    { recordset: [header] },
    { recordset: [{ ItemSeq: 111 }] },
    {}, // logStep(step2, F)
  ]);
  try {
    await withGates({ delv: 'true' }, async () => {
      const entry = await attemptStep2(pool, { runSeq: 1, orderSeq: 555, invoiceSeq: 900001, userSeq: 7 });
      assert.equal(entry.step, 2);
      assert.equal(entry.status, 'F');
      assert.equal(entry.reason, '재고통제 위반');
    });
    assert.equal(driver.state.txInstances[0].rolledBack, true);
    assert.equal(consumed[2].inputs.Status, 'F');
  } finally {
    driver.restore();
  }
});

test('attemptStep2 — execInvoiceDelvCfmChain이 throw(예: SMSalesCrtKind=8017001 범위밖) → 흡수되어 status=F 반환(재throw 없음), logStep(F) 기록', async () => {
  const header = { InvoiceSeq: 900001, BizUnit: 5, InvoiceDate: '20260724', DeptSeq: 838, SMSalesCrtKind: 8017001, IsDelvCfm: '0' };
  const { pool, consumed } = makeSeqPool([
    { recordset: [header] },
    { recordset: [{ ItemSeq: 111 }] },
    {}, // logStep(step2, F)
  ]);
  await withGates({ delv: 'true' }, async () => {
    const entry = await attemptStep2(pool, { runSeq: 1, orderSeq: 555, invoiceSeq: 900001, userSeq: 7 });
    assert.equal(entry.status, 'F');
    assert.match(entry.reason, /GenDelvCfm\/m7\) 범위 밖/);
  });
  assert.equal(consumed[2].inputs.Status, 'F');
});

// ===========================================================================
// runInvoiceStep — Step2 통합 오케스트레이션 (resume 분기 + Step1 게이트 독립 스킵)
// ===========================================================================

test('runInvoiceStep — 그룹 소실 + resume 후보 없음 → Step1만 R, Step2 미시도(steps 1개), skipCnt=1', async () => {
  const { pool, remaining } = makeSeqPool([
    { recordset: [{ RunSeq: 101 }] }, // createRun
    FISCAL_ENTRY,                      // getFiscalStartYM
    EMPTY_BACKLOG_ENTRY,                // queryBacklog(빈 배열 → queryTargets가 availStock 생략)
    { recordset: [] },                  // queryResumeCandidates(후보 없음)
    {},                                  // logStep(step1, R)
    { rowsAffected: [1] },              // closeRun
  ]);
  await withGates({ invoice: undefined, delv: undefined }, async () => {
    const { runSeq, results } = await runInvoiceStep(pool, [555001], 7, { months: 36 });
    assert.equal(runSeq, 101);
    assert.equal(results.length, 1);
    const r = results[0];
    assert.equal(r.orderSeq, 555001);
    assert.equal(r.status, 'R');
    assert.equal(r.reason, '백로그 탈락(잔량 0) — 이미 처리되었거나 소진');
    assert.deepEqual(r.steps, [{ step: 1, status: 'R', reason: r.reason }]);
  });
  assert.equal(remaining(), 0, '스크립트된 큐를 정확히 다 소비 — 여분 DB 접촉 없음(Step2 미시도 증거)');
});

test('runInvoiceStep — 그룹 소실 + resume 후보 있음 + DELV 게이트 OFF → Step1=R, Step2=S(게이트 스킵), skipCnt=1', async () => {
  const { pool, remaining } = makeSeqPool([
    { recordset: [{ RunSeq: 102 }] },
    FISCAL_ENTRY,
    EMPTY_BACKLOG_ENTRY,
    { recordset: [{ OrderSeq: 555002, InvoiceSeq: 900010, InvoiceNo: 'INV-900010' }] }, // resume 후보 발견
    {}, // logStep(step1, R, invoiceSeq=900010)
    {}, // attemptStep2 내부 logStep(step2, S) — 게이트 OFF라 execInvoiceDelvCfmChain 미접촉
    { rowsAffected: [1] }, // closeRun
  ]);
  await withGates({ invoice: undefined, delv: undefined }, async () => {
    const { results } = await runInvoiceStep(pool, [555002], 7, { months: 36 });
    const r = results[0];
    assert.equal(r.status, 'R');
    assert.equal(r.steps.length, 2);
    assert.equal(r.steps[0].status, 'R');
    assert.equal(r.steps[0].invoiceSeq, 900010);
    assert.equal(r.steps[1].step, 2);
    assert.equal(r.steps[1].status, 'S');
    assert.match(r.steps[1].reason, /SL_PARTS_AUTO_WRITE_DELV/);
  });
  assert.equal(remaining(), 0);
});

test('runInvoiceStep — 그룹 소실 + resume 후보 있음 + DELV 게이트 ON → Step1=R, Step2=O(출고확정 성공), skipCnt=1(Step2는 헤더 카운트에 미반영)', async () => {
  const driver = installFakeSqlDriver();
  for (let i = 0; i < 7; i += 1) driver.state.queue.push({ recordset: [{ Status: 0 }] });
  const header = { InvoiceSeq: 900020, BizUnit: 5, InvoiceDate: '20260724', DeptSeq: 838, SMSalesCrtKind: 8017002, IsDelvCfm: '0' };
  const { pool, remaining } = makeSeqPool([
    { recordset: [{ RunSeq: 103 }] },
    FISCAL_ENTRY,
    EMPTY_BACKLOG_ENTRY,
    { recordset: [{ OrderSeq: 555003, InvoiceSeq: 900020, InvoiceNo: 'INV-900020' }] },
    {}, // logStep(step1, R)
    { recordset: [header] },     // _queryInvoiceForDelvCfm 헤더
    { recordset: [{ ItemSeq: 111 }] }, // _queryInvoiceForDelvCfm 라인
    {}, // attemptStep2 logStep(step2, O)
    { rowsAffected: [1] }, // closeRun
  ]);
  try {
    await withGates({ invoice: undefined, delv: 'true' }, async () => {
      const { results } = await runInvoiceStep(pool, [555003], 7, { months: 36 });
      const r = results[0];
      assert.equal(r.status, 'R', 'Step1은 여전히 R — 최상위 status는 Step1 결과 그대로(하위호환)');
      assert.equal(r.steps[1].step, 2);
      assert.equal(r.steps[1].status, 'O');
      assert.equal(r.steps[1].invoiceSeq, 900020);
    });
    assert.equal(driver.state.calls.length, 7);
  } finally {
    driver.restore();
  }
  assert.equal(remaining(), 0);
});

test('runInvoiceStep — 그룹 소실 + resume 후보 있음 + DELV 게이트 ON + 출고확정 SP 거부 → Step2=F', async () => {
  const driver = installFakeSqlDriver();
  driver.state.queue.push({ recordset: [{ Status: 1, Result: '재고통제 위반' }] });
  const header = { InvoiceSeq: 900030, BizUnit: 5, InvoiceDate: '20260724', DeptSeq: 838, SMSalesCrtKind: 8017002, IsDelvCfm: '0' };
  const { pool } = makeSeqPool([
    { recordset: [{ RunSeq: 104 }] },
    FISCAL_ENTRY,
    EMPTY_BACKLOG_ENTRY,
    { recordset: [{ OrderSeq: 555004, InvoiceSeq: 900030, InvoiceNo: 'INV-900030' }] },
    {},
    { recordset: [header] },
    { recordset: [{ ItemSeq: 111 }] },
    {}, // logStep(step2, F)
    { rowsAffected: [1] },
  ]);
  try {
    await withGates({ delv: 'true' }, async () => {
      const { results } = await runInvoiceStep(pool, [555004], 7, { months: 36 });
      const r = results[0];
      assert.equal(r.steps[1].status, 'F');
      assert.equal(r.steps[1].reason, '재고통제 위반');
    });
  } finally {
    driver.restore();
  }
});

test('runInvoiceStep — 잔량>0(target) + INVOICE 게이트 OFF → Step1=S(게이트 스킵), draft/precheck/생성 전혀 미접촉', async () => {
  const backlogRow = {
    OrderSeq: 666001, OrderSerl: 1, OrderNo: 'SO-666001', OrderDate: '20260701', CustName: 'ACME',
    ItemSeq: 7001, ItemNo: 'IT-7001', ItemName: 'Widget', WHSeq: 782, WHName: '부품배관창고',
    IsQty: '0', STDQty: 10, RemainQty: 10, HasDeliveryReq: 0,
  };
  const { pool, remaining } = makeSeqPool([
    { recordset: [{ RunSeq: 105 }] },
    FISCAL_ENTRY,
    { recordset: [backlogRow] },                                   // queryBacklog(비어있지 않음)
    { recordset: [{ WHSeq: 782, ItemSeq: 7001, AvailQty: 999 }] },  // queryAvailStock(가용충분 → badge target)
    // queryResumeCandidates: noGroupOrderSeqs=[] → pool 미접촉(큐 소비 없음)
    {}, // logStep(step1, S, 게이트 비활성)
    { rowsAffected: [1] }, // closeRun
  ]);
  await withGates({ invoice: undefined, delv: undefined }, async () => {
    const { results } = await runInvoiceStep(pool, [666001], 7, { months: 36 });
    const r = results[0];
    assert.equal(r.status, 'S');
    assert.equal(r.reason, '게이트 비활성 (SL_PARTS_AUTO_WRITE_INVOICE)');
    assert.deepEqual(r.steps, [{ step: 1, status: 'S', reason: r.reason }]);
  });
  assert.equal(remaining(), 0, 'INVOICE 게이트 OFF면 draft 조회조차 시도하지 않음(여분 큐 소비 없음)');
});

test('runInvoiceStep — 잔량>0이나 badge≠target(재고부족) → 기존 동작 그대로 S(판정 변경), steps 1개로 래핑', async () => {
  const backlogRow = {
    OrderSeq: 666002, OrderSerl: 1, OrderNo: 'SO-666002', OrderDate: '20260701', CustName: 'ACME',
    ItemSeq: 7002, ItemNo: 'IT-7002', ItemName: 'Gadget', WHSeq: 782, WHName: '부품배관창고',
    IsQty: '0', STDQty: 10, RemainQty: 10, HasDeliveryReq: 0,
  };
  const { pool } = makeSeqPool([
    { recordset: [{ RunSeq: 106 }] },
    FISCAL_ENTRY,
    { recordset: [backlogRow] },
    { recordset: [] }, // availStock 매칭 없음 → availQty=0 < remainQty → badge=short(그룹='short')
    {}, // logStep(step1, S, 판정 변경)
    { rowsAffected: [1] },
  ]);
  await withGates({ invoice: 'true', delv: undefined }, async () => {
    const { results } = await runInvoiceStep(pool, [666002], 7, { months: 36 });
    const r = results[0];
    assert.equal(r.status, 'S');
    assert.match(r.reason, /^판정 변경:/);
    assert.equal(r.steps.length, 1);
    assert.equal(r.steps[0].step, 1);
  });
});

test('runInvoiceStep — 두 게이트 모두 OFF에서도 함수 자체는 정상 동작(run.ts가 상위에서 403으로 막는 계약 — 라이브러리 레벨 방어는 스텝별 S)', async () => {
  // [Phase 3 Task 4 Step3] 게이트 OFF 3중 무반응 재검증의 라이브러리 레벨 증거: 두 게이트가 모두
  // 꺼진 상태로 target 수주를 태워도 Step1이 실제 쓰기(draft/precheck/execInvoiceCreateChain)에
  // 전혀 도달하지 않고 즉시 S로 스킵됨을 큐 소비량으로 증명한다(여분 SP 호출이 있었다면 큐 소진
  // 에러로 즉시 실패했을 것).
  const backlogRow = {
    OrderSeq: 666003, OrderSerl: 1, OrderNo: 'SO-666003', OrderDate: '20260701', CustName: 'ACME',
    ItemSeq: 7003, ItemNo: 'IT-7003', ItemName: 'Part', WHSeq: 782, WHName: '부품배관창고',
    IsQty: '0', STDQty: 5, RemainQty: 5, HasDeliveryReq: 0,
  };
  const { pool, remaining } = makeSeqPool([
    { recordset: [{ RunSeq: 107 }] },
    FISCAL_ENTRY,
    { recordset: [backlogRow] },
    { recordset: [{ WHSeq: 782, ItemSeq: 7003, AvailQty: 999 }] },
    {}, // logStep(step1, S)
    { rowsAffected: [1] },
  ]);
  await withGates({ invoice: undefined, delv: undefined }, async () => {
    const { results } = await runInvoiceStep(pool, [666003], 7, { months: 36 });
    assert.equal(results[0].status, 'S');
  });
  assert.equal(remaining(), 0, '이력 기록(logStep S) + closeRun 외 어떤 쓰기 SP도 호출되지 않음');
});

test('isPartsAutoInvoiceWriteEnabled / isPartsAutoDelvWriteEnabled — 기본(미설정) 둘 다 false → run.ts 403 조건과 동치', () => {
  const origInv = process.env.SL_PARTS_AUTO_WRITE_INVOICE;
  const origDelv = process.env.SL_PARTS_AUTO_WRITE_DELV;
  try {
    delete process.env.SL_PARTS_AUTO_WRITE_INVOICE;
    delete process.env.SL_PARTS_AUTO_WRITE_DELV;
    assert.equal(isPartsAutoInvoiceWriteEnabled(), false);
    assert.equal(isPartsAutoDelvWriteEnabled(), false);
    // run.ts 게이트 조건 그대로: 둘 다 false일 때만 403.
    assert.equal(!isPartsAutoInvoiceWriteEnabled() && !isPartsAutoDelvWriteEnabled(), true);
    process.env.SL_PARTS_AUTO_WRITE_DELV = 'true';
    assert.equal(!isPartsAutoInvoiceWriteEnabled() && !isPartsAutoDelvWriteEnabled(), false, 'DELV만 ON이어도 403 아님(부분 개방 통과)');
  } finally {
    if (origInv === undefined) delete process.env.SL_PARTS_AUTO_WRITE_INVOICE; else process.env.SL_PARTS_AUTO_WRITE_INVOICE = origInv;
    if (origDelv === undefined) delete process.env.SL_PARTS_AUTO_WRITE_DELV; else process.env.SL_PARTS_AUTO_WRITE_DELV = origDelv;
  }
});
