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
  runInvoiceStep, isPartsAutoInvoiceWriteEnabled, isPartsAutoDelvWriteEnabled, isPartsAutoBillWriteEnabled,
  queryResumeCandidates, queryBillResumeCandidates, attemptStep2, attemptStep3, resolveOppAccSeq,
  tryAcquireRunLock, releaseRunLock, isRunLocked,
} from './slPartsAutoRun.mjs';

// ─── 게이트 env 헬퍼 ─────────────────────────────────────────────────────────
// [Phase 4 Task 4] bill 키 추가 — SL_PARTS_AUTO_WRITE_BILL(Step3) 독립 관리. 기존 호출부(invoice/delv만
// 넘기는 기존 테스트)는 bill 미지정 시 항상 OFF로 정규화되어 회귀 영향 없음(기존과 동일 동작).

async function withGates({ invoice, delv, bill }, fn) {
  const origInv = process.env.SL_PARTS_AUTO_WRITE_INVOICE;
  const origDelv = process.env.SL_PARTS_AUTO_WRITE_DELV;
  const origBill = process.env.SL_PARTS_AUTO_WRITE_BILL;
  if (invoice === undefined) delete process.env.SL_PARTS_AUTO_WRITE_INVOICE;
  else process.env.SL_PARTS_AUTO_WRITE_INVOICE = invoice;
  if (delv === undefined) delete process.env.SL_PARTS_AUTO_WRITE_DELV;
  else process.env.SL_PARTS_AUTO_WRITE_DELV = delv;
  if (bill === undefined) delete process.env.SL_PARTS_AUTO_WRITE_BILL;
  else process.env.SL_PARTS_AUTO_WRITE_BILL = bill;
  try {
    return await fn();
  } finally {
    if (origInv === undefined) delete process.env.SL_PARTS_AUTO_WRITE_INVOICE;
    else process.env.SL_PARTS_AUTO_WRITE_INVOICE = origInv;
    if (origDelv === undefined) delete process.env.SL_PARTS_AUTO_WRITE_DELV;
    else process.env.SL_PARTS_AUTO_WRITE_DELV = origDelv;
    if (origBill === undefined) delete process.env.SL_PARTS_AUTO_WRITE_BILL;
    else process.env.SL_PARTS_AUTO_WRITE_BILL = origBill;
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
// [Phase 3 최종리뷰 Important I-1] tryAcquireRunLock / releaseRunLock / isRunLocked —
// run API 동시 실행 락(모듈 스코프 in-flight 플래그).
// ===========================================================================
// 이 파일의 다른 테스트(runInvoiceStep 등)는 이 락을 전혀 건드리지 않는다(락은 API 레이어
// 전용, runInvoiceStep 자신은 모른다) — 그래도 테스트 격리를 위해 각 테스트 앞뒤로 해제 상태를
// 보장한다(다른 테스트 파일과의 module 캐시 공유 영향 없음 — node:test는 파일 단위 프로세스).

test('tryAcquireRunLock/releaseRunLock: 사전조건 — 락 해제 상태에서 시작', () => {
  assert.equal(isRunLocked(), false, '테스트 스위트 시작 시 락은 해제 상태여야 한다(선행 테스트 누수 없음)');
});

test('tryAcquireRunLock: 최초 획득은 true, 보유 중 재시도는 false(이미 실행 중)', () => {
  assert.equal(tryAcquireRunLock(), true, '첫 획득은 성공해야 한다');
  try {
    assert.equal(tryAcquireRunLock(), false, '보유 중인 락을 다시 획득 시도하면 false여야 한다(BUSY 판정 근거)');
    assert.equal(isRunLocked(), true);
  } finally {
    releaseRunLock();
  }
});

test('releaseRunLock: 해제 후 재획득 가능(순차 실행은 막지 않음)', () => {
  assert.equal(tryAcquireRunLock(), true);
  releaseRunLock();
  assert.equal(isRunLocked(), false);
  assert.equal(tryAcquireRunLock(), true, '해제 후에는 다시 획득 가능해야 한다');
  releaseRunLock();
});

test('releaseRunLock: 이미 해제된 상태에서 호출해도 안전(멱등, throw 없음)', () => {
  assert.equal(isRunLocked(), false);
  assert.doesNotThrow(() => releaseRunLock());
  assert.equal(isRunLocked(), false);
});

// [I-1 핵심 요구사항] "동시 2호출 fake로 하나는 409" — run.ts 핸들러 흐름(게이트/파라미터 검증
// 통과 후 tryAcquireRunLock→작업→finally releaseRunLock)을 가짜 비동기 작업으로 재현해, 실제
// Promise.all 동시 호출에서 정확히 하나만 BUSY(409에 대응하는 코드)를 받는지 검증한다.
test('동시 실행 시뮬레이션(Promise.all 2회) — 하나는 정상 처리, 다른 하나는 즉시 BUSY(409) — 락 누수 없음', async () => {
  assert.equal(isRunLocked(), false, '사전조건: 락 해제 상태');

  // run.ts 핸들러의 실제 배선과 동형: 락 획득 실패 시 즉시 409 BUSY, 성공 시 try/finally로
  // runInvoiceStep 자리(비동기 DB 왕복)를 흉내낸 뒤 반드시 해제.
  async function fakeRunHandler() {
    if (!tryAcquireRunLock()) {
      return { status: 409, code: 'BUSY' };
    }
    try {
      await new Promise((resolve) => setTimeout(resolve, 15)); // runInvoiceStep(DB 왕복) 자리
      return { status: 200, code: 'OK' };
    } finally {
      releaseRunLock();
    }
  }

  const [r1, r2] = await Promise.all([fakeRunHandler(), fakeRunHandler()]);
  const statuses = [r1.status, r2.status].sort((a, b) => a - b);
  assert.deepEqual(statuses, [200, 409], '동시 2호출 중 정확히 하나는 200(OK), 하나는 409(BUSY)여야 한다');
  const busy = [r1, r2].find((r) => r.status === 409);
  assert.equal(busy.code, 'BUSY');
  assert.equal(isRunLocked(), false, '두 호출 모두 완료된 후에는 락이 해제되어 있어야 한다(누수 없음)');
});

test('작업 도중 예외가 발생해도 finally에서 락이 해제됨(누수 방지, run.ts의 catch→finally 배선과 동형)', async () => {
  assert.equal(isRunLocked(), false);
  async function fakeRunHandlerThatThrows() {
    if (!tryAcquireRunLock()) return { status: 409, code: 'BUSY' };
    try {
      throw new Error('DB_ERROR 흉내');
    } catch {
      return { status: 500, code: 'DB_ERROR' };
    } finally {
      releaseRunLock();
    }
  }
  const result = await fakeRunHandlerThatThrows();
  assert.equal(result.status, 500);
  assert.equal(isRunLocked(), false, '예외가 나도 finally에서 락은 반드시 해제되어야 한다');
});

test('연속 3회 동시 호출(Promise.all 3회) — 정확히 1건만 통과, 나머지 2건은 BUSY', async () => {
  assert.equal(isRunLocked(), false);
  async function fakeRunHandler() {
    if (!tryAcquireRunLock()) return { status: 409 };
    try {
      await new Promise((resolve) => setTimeout(resolve, 10));
      return { status: 200 };
    } finally {
      releaseRunLock();
    }
  }
  const results = await Promise.all([fakeRunHandler(), fakeRunHandler(), fakeRunHandler()]);
  const okCount = results.filter((r) => r.status === 200).length;
  const busyCount = results.filter((r) => r.status === 409).length;
  assert.equal(okCount, 1, '3건 동시 요청 중 정확히 1건만 통과해야 한다');
  assert.equal(busyCount, 2, '나머지 2건은 BUSY여야 한다');
  assert.equal(isRunLocked(), false);
});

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
// [Phase 4 Task 4] queryBillResumeCandidates — Step3(계산서) resume 판정 배치 조회
// ===========================================================================

test('queryBillResumeCandidates — 빈 배열이면 pool.request 미접촉, 빈 Map 반환', async () => {
  const pool = { request() { throw new Error('빈 배열인데 pool.request 호출됨'); } };
  const map = await queryBillResumeCandidates(pool, []);
  assert.equal(map.size, 0);
});

test('queryBillResumeCandidates — 비정수/음수/문자열 인젝션 값은 필터링되어 SQL에 실리지 않음, 전부 걸러지면 미접촉', async () => {
  const pool = { request() { throw new Error('전부 무효값인데 pool.request 호출됨'); } };
  const map = await queryBillResumeCandidates(pool, [0, -1, 1.5, NaN, null, undefined, '1; DROP TABLE _TSLBill--']);
  assert.equal(map.size, 0);
});

test('queryBillResumeCandidates — SQL 텍스트: ADD_DEL 가중(19->18)·IsDelvCfm=1·NOT EXISTS(SalesBillRelation 18->20, 가중 없음)·ROW_NUMBER 전부 포함', async () => {
  let capturedSql = null;
  const pool = {
    request() {
      return {
        async query(sqlText) { capturedSql = sqlText; return { recordset: [] }; },
      };
    },
  };
  await queryBillResumeCandidates(pool, [432426, 432427]);
  assert.ok(capturedSql, 'query 호출됨');
  assert.match(capturedSql, /SUM\(S\.ADD_DEL\)/, 'ADD_DEL 가중 SUM — SourceDaily(19->18) 조회에만 적용');
  assert.match(capturedSql, /HAVING SUM\(S\.ADD_DEL\) > 0/);
  assert.match(capturedSql, /FromTableSeq = 19/);
  assert.match(capturedSql, /ToTableSeq = 18/);
  assert.match(capturedSql, /IsDelvCfm = '1'/, 'Step2 resume(IsDelvCfm=0)과 반대 상태');
  assert.match(capturedSql, /NOT EXISTS/, '계산서 미발행 판별');
  assert.match(capturedSql, /_TSLSalesBillRelation/, '실테이블 — ADD_DEL 가중 없이 EXISTS만');
  assert.match(capturedSql, /FromTableSeq = 18 AND SD\.ToTableSeq = 20/, '18->20 SourceDaily 경유(§7.2 판별과 동형)');
  assert.match(capturedSql, /ROW_NUMBER\(\) OVER \(PARTITION BY L\.OrderSeq ORDER BY L\.InvoiceSeq DESC\)/);
  assert.ok(capturedSql.includes('(432426),(432427)'), '검증된 정수만 VALUES에 인라인');
});

test('queryBillResumeCandidates — recordset을 OrderSeq→{invoiceSeq,invoiceNo} Map으로 정확히 변환', async () => {
  const pool = {
    request() {
      return {
        async query() {
          return {
            recordset: [
              { OrderSeq: 333, InvoiceSeq: 900050, InvoiceNo: 'INV-900050' },
              { OrderSeq: 444, InvoiceSeq: 900060, InvoiceNo: null },
            ],
          };
        },
      };
    },
  };
  const map = await queryBillResumeCandidates(pool, [333, 444]);
  assert.equal(map.size, 2);
  assert.deepEqual(map.get(333), { invoiceSeq: 900050, invoiceNo: 'INV-900050' });
  assert.deepEqual(map.get(444), { invoiceSeq: 900060, invoiceNo: null });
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
// [수정 2 — 리뷰 반영] attemptStep2 — commit 성공(chain.ok===true) 후 logStep('O') 자체가 throw해도
// 'F'로 오기록되지 않고 'O'로 확정 유지되어야 한다. 수정 전 코드는 체인 호출과 O-로깅을 같은 try에
// 묶어, O-로깅 실패가 바깥 catch로 떨어져 이미 커밋된 결과를 'F'로 되돌려 보고했다(+ reason도 SP
// 거부 사유가 아니라 logStep 자체의 에러 메시지로 뒤바뀜). 이 테스트는 수정 전에는 FAIL(RED),
// 수정 후 PASS(GREEN)한다.
// ===========================================================================

test('attemptStep2 — [수정2] DELV 게이트 ON + execInvoiceDelvCfmChain 커밋 성공 후 logStep(O) 자체가 throw해도 status는 O로 유지(F 오기록 없음)', async () => {
  const driver = installFakeSqlDriver();
  for (let i = 0; i < 7; i += 1) driver.state.queue.push({ recordset: [{ Status: 0 }] });
  const header = { InvoiceSeq: 900050, BizUnit: 5, InvoiceDate: '20260724', DeptSeq: 838, SMSalesCrtKind: 8017002, IsDelvCfm: '0' };
  const { pool, remaining } = makeSeqPool([
    { recordset: [header] }, // _queryInvoiceForDelvCfm 헤더
    { recordset: [{ ItemSeq: 111 }] }, // _queryInvoiceForDelvCfm 라인
    () => { throw new Error('DB 순간 단절(O 커밋 후 logStep)'); }, // logStep(step2, O) 자체가 실패
  ]);
  try {
    await withGates({ delv: 'true' }, async () => {
      const entry = await attemptStep2(pool, {
        runSeq: 1, orderSeq: 555, invoiceSeq: 900050, invoiceNo: 'INV-900050', userSeq: 7,
      });
      // ★ 커밋(chain.ok===true) 이후이므로 logStep 실패와 무관하게 결과는 O로 확정되어야 한다.
      assert.deepEqual(entry, {
        step: 2, status: 'O', invoiceSeq: 900050, invoiceNo: 'INV-900050',
      });
    });
    assert.equal(driver.state.txInstances[0].committed, true, '커밋 자체는 이미 완료(logStep과 무관)');
    // 스크립트된 3번째 큐 항목(logStep O)까지 정확히 1회만 소비됨(0=재시도로 인한 잔여 오탐 없음,
    // 음수라면 소진 초과 — 즉 2차 F 재기록 시도가 있었다는 뜻이라 여기서 걸린다).
    assert.equal(remaining(), 0, 'logStep(O) 호출은 (실패했지만) 정확히 1회만 시도됨 — 2차 F 재기록 없음');
  } finally {
    driver.restore();
  }
});

// ===========================================================================
// [Phase 4 마지막 블로커 정정] resolveOppAccSeq — 서버부(드리프트 가드 SELECT + run 스코프 캐시)
// ===========================================================================
// 순수 규칙(resolveOppAccSeqPure) 자체의 red-green은 slPartsAutoRunCodes.test.mjs에 있다. 이 파일은
// 이 함수가 실제로 조회하는지·캐시를 재사용하는지(매번 부르지 않는지)만 겨냥한다.
//
// [2026-07-29 결함 수정] 코드도움 SP `_SCACodeHelpSlipAutoEnvRowAccSeq`의 EXECUTE 권한이 회수돼
// (컨트롤러 실측) 이 가드는 이제 그 SP를 EXEC하지 않고 원천 테이블(`_TACSlipKind`⋈`_TACSlipAutoEnv`
// ⋈`_TACSlipAutoEnvRow`⋈`_TDAAccount`)을 `pool.request().query(...)`로 직접 SELECT한다
// (slPartsAutoRun.mjs `fetchOppAccSeqCandidates` JSDoc 참조) — 아래 fake pool도 `.execute`가 아니라
// `.query`를 스크립트한다.

test('resolveOppAccSeq — 드리프트 가드를 SELECT(EXEC 아님)로 조회해 후보 집합을 얻고, BizUnit 맵으로 해석', async () => {
  let queryCount = 0;
  const pool = {
    request() {
      return {
        async query(sqlText) {
          queryCount += 1;
          assert.match(sqlText, /_TACSlipAutoEnvRow/, 'EXEC가 아니라 원천 테이블 직접 SELECT여야 한다');
          return { recordset: [{ AccSeq: 16 }, { AccSeq: 21 }, { AccSeq: 1581 }] };
        },
      };
    },
  };
  const result = await resolveOppAccSeq(pool, { bizUnit: 1, umBillKind: 8027001 });
  assert.equal(result, 16, 'BizUnit=1(CPT) → OppAccSeq=16');
  assert.equal(queryCount, 1);
});

test('resolveOppAccSeq — cache 객체를 공유하는 2번째 호출은 가드를 다시 조회하지 않는다(run 스코프 캐싱)', async () => {
  let queryCount = 0;
  const pool = {
    request() {
      return {
        async query() {
          queryCount += 1;
          return { recordset: [{ AccSeq: 16 }, { AccSeq: 21 }, { AccSeq: 1581 }] };
        },
      };
    },
  };
  const cache = {};
  const r1 = await resolveOppAccSeq(pool, { bizUnit: 1, umBillKind: 8027001 }, cache);
  const r2 = await resolveOppAccSeq(pool, { bizUnit: 5, umBillKind: 8027001 }, cache);
  assert.equal(r1, 16);
  assert.equal(r2, 21, 'BizUnit=5(ATT) → OppAccSeq=21');
  assert.equal(queryCount, 1, '동일 cache 객체를 공유하면 가드 조회는 최초 1회뿐이어야 한다');
});

test('resolveOppAccSeq — cache를 생략하면(매번 새 객체) 호출마다 다시 조회한다(공유하지 않을 때의 정상 동작)', async () => {
  let queryCount = 0;
  const pool = {
    request() {
      return {
        async query() {
          queryCount += 1;
          return { recordset: [{ AccSeq: 16 }] };
        },
      };
    },
  };
  await resolveOppAccSeq(pool, { bizUnit: 1, umBillKind: 8027001 });
  await resolveOppAccSeq(pool, { bizUnit: 1, umBillKind: 8027001 });
  assert.equal(queryCount, 2, 'cache를 공유하지 않으면 매 호출 조회 — 캐싱은 호출자가 cache 객체를 재사용해야 발생');
});

test('resolveOppAccSeq — 유상사급(UMBillKind=8027011) → 1581, 코드도움 후보에 1581이 있으면 통과', async () => {
  const pool = {
    request() {
      return {
        async query() { return { recordset: [{ AccSeq: 1581 }, { AccSeq: 16 }] }; },
      };
    },
  };
  const result = await resolveOppAccSeq(pool, { bizUnit: 5, umBillKind: 8027011 });
  assert.equal(result, 1581);
});

test('resolveOppAccSeq — 드리프트 감지: BizUnit은 맵에 있으나 후보에 그 AccSeq가 더 이상 없으면 throw', async () => {
  const pool = {
    request() {
      return {
        // 16(BizUnit=1의 매핑값)이 후보 목록에서 빠진 상황을 가정(계정 마스터 변경 시나리오).
        async query() { return { recordset: [{ AccSeq: 21 }, { AccSeq: 1581 }] }; },
      };
    },
  };
  await assert.rejects(
    () => resolveOppAccSeq(pool, { bizUnit: 1, umBillKind: 8027001 }),
    /후보 목록에 없습니다/,
  );
});

test('resolveOppAccSeq — 미관측 BizUnit → throw(가드는 정상 응답했어도 맵 자체에 없으면 fail-loud)', async () => {
  const pool = {
    request() {
      return {
        async query() { return { recordset: [{ AccSeq: 16 }, { AccSeq: 21 }, { AccSeq: 1581 }] }; },
      };
    },
  };
  await assert.rejects(
    () => resolveOppAccSeq(pool, { bizUnit: 9999, umBillKind: 8027001 }),
    /BizUnit=9999/,
  );
});

// ===========================================================================
// [2026-07-29 결함 수정] 드리프트 가드 조회 실패(EXECUTE 권한 회수 재현) — 정책 (a): 파이프라인을
// 죽이지 않는다. 가드를 스킵(경고 로그)하고 BizUnit 맵 값 그대로 반환한다 — throw하지 않는다.
// ===========================================================================

test('resolveOppAccSeq — 가드 조회가 권한거부로 throw해도(EXECUTE 권한 회수 재현) 파이프라인은 죽지 않고 BizUnit 맵 값을 그대로 반환한다', async () => {
  const origWarn = console.warn;
  const warnCalls = [];
  console.warn = (...args) => { warnCalls.push(args); };
  try {
    const pool = {
      request() {
        return {
          async query() {
            throw new Error("The EXECUTE permission was denied on the object '_SCACodeHelpSlipAutoEnvRowAccSeq', database 'EVDM'.");
          },
        };
      },
    };
    const result = await resolveOppAccSeq(pool, { bizUnit: 5, umBillKind: 8027001 });
    assert.equal(result, 21, 'BizUnit=5(ATT) → OppAccSeq=21, 가드 실패와 무관하게 맵 값 그대로 반환');
    assert.ok(warnCalls.length >= 1, '가드 실패는 무음이 아니라 경고 로그를 남겨야 한다');
  } finally {
    console.warn = origWarn;
  }
});

test('resolveOppAccSeq — 가드 조회 실패 후에도 BizUnit이 맵 밖이면 여전히 fail-loud(가드 스킵이 1차 안전망을 무력화하지 않는다)', async () => {
  const origWarn = console.warn;
  console.warn = () => {};
  try {
    const pool = {
      request() {
        return { async query() { throw new Error('permission denied'); } };
      },
    };
    await assert.rejects(
      () => resolveOppAccSeq(pool, { bizUnit: 9999, umBillKind: 8027001 }),
      /BizUnit=9999/,
      '가드가 스킵돼도 BizUnit 맵 체크(1차 안전망)는 그대로 살아있어야 한다',
    );
  } finally {
    console.warn = origWarn;
  }
});

test('resolveOppAccSeq — 가드 조회 실패는 cache에 null로 남아 같은 run 안에서 재시도(재실패)하지 않는다', async () => {
  let queryCount = 0;
  const origWarn = console.warn;
  console.warn = () => {};
  try {
    const pool = {
      request() {
        return {
          async query() {
            queryCount += 1;
            throw new Error('permission denied');
          },
        };
      },
    };
    const cache = {};
    const r1 = await resolveOppAccSeq(pool, { bizUnit: 1, umBillKind: 8027001 }, cache);
    const r2 = await resolveOppAccSeq(pool, { bizUnit: 5, umBillKind: 8027001 }, cache);
    assert.equal(r1, 16);
    assert.equal(r2, 21);
    assert.equal(queryCount, 1, '실패도 캐시(null)돼 같은 run의 2번째 호출은 다시 조회하지 않아야 한다');
    assert.equal(cache.validAccSeqSet, null);
  } finally {
    console.warn = origWarn;
  }
});

// ===========================================================================
// [Phase 4 Task 4] attemptStep3 — 신규 Step3(세금계산서) 시도 헬퍼, BILL 게이트 독립 판정
// ===========================================================================

test('attemptStep3 — BILL 게이트 OFF면 queryBillDraft/execBillSaveChain 미호출, status=S 반환 + logStep(step=3,S) 기록', async () => {
  // pool.request()가 정확히 1회(logStep)만 호출돼야 한다 — 2회째 호출(draft 조회 등)이 발생하면
  // 게이트 체크를 건너뛰고 실제 조회를 시도했다는 뜻이라 여기서 즉시 걸린다.
  let requestCallCount = 0;
  let logCalled = null;
  const pool = {
    request() {
      requestCallCount += 1;
      if (requestCallCount > 1) throw new Error('게이트 OFF인데 pool.request가 2회 이상 호출됨(draft 조회 시도 의심)');
      return {
        input(name, _t, v) { (this._i ??= {})[name] = v; return this; },
        async query() { logCalled = { ...this._i }; return {}; },
      };
    },
  };
  await withGates({ bill: undefined }, async () => {
    const entry = await attemptStep3(pool, { runSeq: 1, orderSeq: 555, invoiceSeq: 900001, invoiceNo: 'INV-900001', userSeq: 7 });
    assert.deepEqual(entry, { step: 3, status: 'S', invoiceSeq: 900001, invoiceNo: 'INV-900001', reason: '게이트 비활성 (SL_PARTS_AUTO_WRITE_BILL)' });
  });
  assert.equal(requestCallCount, 1, 'pool.request는 logStep 1회만 호출되어야 한다');
  assert.equal(logCalled?.Step, 3);
  assert.equal(logCalled?.Status, 'S');
  assert.equal(logCalled?.InvoiceSeq, 900001);
});

test('attemptStep3 — 게이트 OFF + logStep 자체 실패해도 throw하지 않고 S 반환(이력 기록 실패는 무시)', async () => {
  const pool = { request() { return { input() { return this; }, async query() { throw new Error('DB 순간 단절'); } }; } };
  await withGates({ bill: undefined }, async () => {
    const entry = await attemptStep3(pool, { runSeq: 1, orderSeq: 555, invoiceSeq: 1, userSeq: 7 });
    assert.equal(entry.status, 'S');
  });
});

test('attemptStep3 — BILL 게이트 ON + queryBillDraft 헤더 조회결과 없음 → status=F(draft 단계 실패, execBillSaveChain 미도달)', async () => {
  const { pool, consumed } = makeSeqPool([
    { recordset: [] }, // execBillJumpSp _SSLInvoiceJumpQuery — 헤더 없음
    {}, // logStep(step3, F)
  ]);
  await withGates({ bill: 'true' }, async () => {
    const entry = await attemptStep3(pool, { runSeq: 1, orderSeq: 555, invoiceSeq: 900001, invoiceNo: 'INV-900001', userSeq: 7 });
    assert.equal(entry.step, 3);
    assert.equal(entry.status, 'F');
    assert.match(entry.reason, /헤더 조회 결과 없음/);
  });
  assert.equal(consumed[1].inputs.Step, 3);
  assert.equal(consumed[1].inputs.Status, 'F');
});

// [Phase 4 마지막 블로커 정정 — 2026-07-26 재검증] 이전엔 "이 파이프라인엔 OppAccSeq를 채우는
// 경로가 어디에도 없다(§6.3 caller-required)"였으나, 통제변수를 CustSeq/DeptSeq→BizUnit×UMBillKind로
// 바꾼 재검증(invoice_to_bill_jump.md §8 정정)으로 완전 결정론임이 확인되어 attemptStep3이 이제
// `resolveOppAccSeq`로 직접 채운다. 아래 테스트는 그 새 배선을 겨냥한다 — "미관측 BizUnit이면 여전히
// fail-loud로 F" / "관측된 BizUnit이면 OppAccSeq가 채워져 그 다음 단계까지 진행"의 두 갈래.
//
// resolveBillTypeAndEvid(ksXmlWrite.mjs)는 `new sql.Request(poolOrTx)`(mssql 패키지의 실 클래스)를
// 직접 호출한다 — makeSeqPool의 pool.request() 체인이 아니라 installFakeSqlDriver의 전역
// sql.Transaction/sql.Request 패치를 거친다(execWriteChain류와 동일 계약). 따라서 이 테스트는 두
// 러너를 함께 쓴다: makeSeqPool = queryBillDraft(execBillJumpSp의 pool.request())/resolveOppAccSeq의
// 코드도움 SP EXEC(pool.request())/logStep, driver.state.queue = resolveBillTypeAndEvid의 2개 EXEC.
test('attemptStep3 — BILL 게이트 ON + 미관측 BizUnit(맵에 없음) → resolveOppAccSeq가 throw → F(execBillSaveChain 미도달, 지어내지 않음)', async () => {
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [{ UMBillType: 8026001, UMBillTypeName: '계산서(일반)' }] }, // _SSLGetExpKindBillType
    { recordset: [{ EvidSeq: 84, EvidName: '전자세금계산서(일반과세)' }] },   // _SSLGetBillTypeEvid
  );
  // BizUnit=999 — invoice_to_bill_jump.md §8 재검증 24그룹(실측 BizUnit×UMBillKind) 밖의 미관측
  // 사업부문. resolveOppAccSeqPure가 BizUnit 맵에서 못 찾고 throw해야 한다(추측 대입 금지).
  const headerRow = {
    InvoiceSeq: 900002, BizUnit: 999, SMExpKind: 8009001, DeptSeq: 885, EmpSeq: 1405, CustSeq: 86810,
    CurrSeq: 1, ExRate: 1, Remark: '', TotCurAmt: 12000, TotVat: 1200, TotAmt: 13200, IsDelvCfm: '1',
  };
  const itemRow = {
    InvoiceSeq: 900002, InvoiceSerl: 1, Qty: 1, Price: 12000, CurAmt: 12000, CurVAT: 1200,
    DomAmt: 12000, DomVAT: 1200, Remark: '', ItemSeq: 604917, UnitSeq: 1, STDUnitSeq: 1, STDQty: 1,
    WHSeq: 265, LotNo: '', SerialNo: '',
  };
  const { pool, consumed } = makeSeqPool([
    { recordset: [headerRow] }, // execBillJumpSp _SSLInvoiceJumpQuery
    { recordset: [itemRow] },   // execBillJumpSp _SSLInvoiceItemJumpQuery
    { recordset: [{ AccSeq: 16 }, { AccSeq: 21 }, { AccSeq: 1581 }] }, // fetchOppAccSeqCandidates(코드도움 SP)
    {}, // logStep(step3, F)
  ]);
  try {
    await withGates({ bill: 'true' }, async () => {
      const entry = await attemptStep3(pool, { runSeq: 1, orderSeq: 555, invoiceSeq: 900002, invoiceNo: 'INV-900002', userSeq: 7 });
      assert.equal(entry.step, 3);
      assert.equal(entry.status, 'F');
      assert.match(entry.reason, /BizUnit=999/, '미관측 BizUnit이면 resolveOppAccSeq가 던진 사유가 그대로 F 사유가 되어야 한다');
    });
    assert.equal(consumed[3].inputs.Step, 3);
    assert.equal(consumed[3].inputs.Status, 'F');
    assert.match(consumed[3].inputs.ErrMsg, /BizUnit=999/);
  } finally {
    driver.restore();
  }
});

// [Phase 4 마지막 블로커 정정] 관측된 BizUnit(맵에 있음, 782 실사용 BizUnit=1→CPT)이면 OppAccSeq가
// 정상 해석되어 더 이상 F 사유가 되지 않는다 — 이를 증명하기 위해 Sales 라인에 고의로 유효하지 않은
// ItemSeq(0)를 넣어 `execBillSaveChain`의 별개 가드(assertSalesItemLineFields)에서 F가 나게 한다.
// OppAccSeq가 여전히 막았다면 validateBillDraft 단계에서 "OppAccSeq" 사유로 먼저 F가 났을 것이므로,
// 이 테스트가 ItemSeq 사유로 F가 나는 것 자체가 OppAccSeq 배선 성공의 증거다.
test('attemptStep3 — BILL 게이트 ON + 관측된 BizUnit(1→CPT) → OppAccSeq 자동 해석(16), validateBillDraft 통과 후 execBillSaveChain의 별개 가드(ItemSeq)에서 F', async () => {
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [{ UMBillType: 8026001, UMBillTypeName: '계산서(일반)' }] }, // _SSLGetExpKindBillType
    { recordset: [{ EvidSeq: 84, EvidName: '전자세금계산서(일반과세)' }] },   // _SSLGetBillTypeEvid
  );
  const headerRow = {
    InvoiceSeq: 900010, BizUnit: 1, SMExpKind: 8009001, DeptSeq: 885, EmpSeq: 1405, CustSeq: 86810,
    CurrSeq: 1, ExRate: 1, Remark: '', TotCurAmt: 12000, TotVat: 1200, TotAmt: 13200, IsDelvCfm: '1',
  };
  const itemRow = {
    InvoiceSeq: 900010, InvoiceSerl: 1, Qty: 1, Price: 12000, CurAmt: 12000, CurVAT: 1200,
    DomAmt: 12000, DomVAT: 1200, Remark: '', ItemSeq: 0, UnitSeq: 1, STDUnitSeq: 1, STDQty: 1,
    WHSeq: 265, LotNo: '', SerialNo: '',
  };
  const { pool, consumed } = makeSeqPool([
    { recordset: [headerRow] }, // execBillJumpSp _SSLInvoiceJumpQuery
    { recordset: [itemRow] },   // execBillJumpSp _SSLInvoiceItemJumpQuery
    { recordset: [{ AccSeq: 16 }, { AccSeq: 21 }, { AccSeq: 1581 }] }, // fetchOppAccSeqCandidates — 16 포함(드리프트 없음)
    {}, // logStep(step3, F) — execBillSaveChain의 assertSalesItemLineFields throw
  ]);
  try {
    await withGates({ bill: 'true' }, async () => {
      const entry = await attemptStep3(pool, { runSeq: 1, orderSeq: 555, invoiceSeq: 900010, invoiceNo: 'INV-900010', userSeq: 7 });
      assert.equal(entry.step, 3);
      assert.equal(entry.status, 'F');
      assert.doesNotMatch(entry.reason, /OppAccSeq/, 'OppAccSeq는 더 이상 F 사유가 아니어야 한다(자동 해석 성공)');
      assert.match(entry.reason, /ItemSeq/, 'validateBillDraft를 통과해 execBillSaveChain의 ItemSeq 가드까지 도달했어야 한다');
    });
    assert.equal(consumed[3].inputs.Step, 3);
    assert.match(consumed[3].inputs.ErrMsg, /ItemSeq/);
  } finally {
    driver.restore();
  }
});

// [Phase 4 마지막 블로커 정정] caller-required override는 제거했다 — `mapInvoiceToBillDraft`가
// OppAccSeq를 무조건 null로 세팅하므로(위 attemptStep3 JSDoc 참조) "이미 값이 있으면 존중"할 대상이
// 이 호출 경로에 존재하지 않는다(죽은 분기를 테스트로 남기지 않는다, 판단 근거는 보고서 참조).

test('attemptStep3 — F 판정 경로에서 logStep 자체가 실패해도 throw하지 않고 F 반환 유지(이력 기록 실패는 무시)', async () => {
  const { pool } = makeSeqPool([
    { recordset: [] }, // 헤더 없음 → 즉시 draft 단계 실패
    () => { throw new Error('DB 순간 단절(F 로깅)'); }, // logStep(step3, F) 자체가 실패
  ]);
  await withGates({ bill: 'true' }, async () => {
    const entry = await attemptStep3(pool, { runSeq: 1, orderSeq: 555, invoiceSeq: 900003, userSeq: 7 });
    assert.equal(entry.status, 'F');
    assert.match(entry.reason, /헤더 조회 결과 없음/);
  });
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
    { recordset: [] },                  // [Phase 4 Task 4] queryBillResumeCandidates(후보 없음)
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
    { recordset: [] }, // [Phase 4 Task 4] queryBillResumeCandidates(Step2 resume 우선이라 미사용이나 배치조회 자체는 항상 실행)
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
    { recordset: [] }, // [Phase 4 Task 4] queryBillResumeCandidates(Step2 resume 우선이라 미사용)
    {}, // logStep(step1, R)
    { recordset: [header] },     // _queryInvoiceForDelvCfm 헤더
    { recordset: [{ ItemSeq: 111 }] }, // _queryInvoiceForDelvCfm 라인
    {}, // attemptStep2 logStep(step2, O)
    {}, // [Phase 4 Task 4] Step2=O → attemptStep3 진입, BILL 게이트 미지정(OFF) → logStep(step3, S)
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
      assert.equal(r.steps[2].step, 3, '[Phase 4 Task 4] Step2=O 직후 Step3도 시도됨');
      assert.equal(r.steps[2].status, 'S', 'BILL 게이트 미지정(OFF) — 게이트 스킵');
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
    { recordset: [] }, // [Phase 4 Task 4] queryBillResumeCandidates(Step2 resume 우선이라 미사용)
    {},
    { recordset: [header] },
    { recordset: [{ ItemSeq: 111 }] },
    {}, // logStep(step2, F) — Step2=F이므로 Step3은 시도되지 않음(추가 큐 불필요)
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

// ===========================================================================
// [Phase 4 Task 4] runInvoiceStep — Step3 전용 resume 분기(출고확정 완료·계산서 미발행)
// ===========================================================================

test('runInvoiceStep — 그룹 소실 + Step2 resume 후보 없음 + Step3 resume 후보 있음 + BILL 게이트 OFF → Step1=R, Step3=S(게이트 스킵)', async () => {
  const { pool, remaining } = makeSeqPool([
    { recordset: [{ RunSeq: 120 }] },
    FISCAL_ENTRY,
    EMPTY_BACKLOG_ENTRY,
    { recordset: [] }, // queryResumeCandidates(Step2 후보 없음)
    { recordset: [{ OrderSeq: 555005, InvoiceSeq: 900040, InvoiceNo: 'INV-900040' }] }, // queryBillResumeCandidates(Step3 후보 발견)
    {}, // logStep(step1, R)
    {}, // attemptStep3 게이트 OFF → logStep(step3, S)
    { rowsAffected: [1] }, // closeRun
  ]);
  await withGates({ invoice: undefined, delv: undefined, bill: undefined }, async () => {
    const { results } = await runInvoiceStep(pool, [555005], 7, { months: 36 });
    const r = results[0];
    assert.equal(r.status, 'R');
    assert.match(r.reason, /계산서 미발행/);
    assert.equal(r.steps.length, 2, 'Step1(R)+Step3만 시도됨(Step2는 아예 배선되지 않음)');
    assert.equal(r.steps[0].step, 1);
    assert.equal(r.steps[0].invoiceSeq, 900040);
    assert.equal(r.steps[1].step, 3);
    assert.equal(r.steps[1].status, 'S');
    assert.match(r.steps[1].reason, /SL_PARTS_AUTO_WRITE_BILL/);
  });
  assert.equal(remaining(), 0);
});

// [Phase 4 마지막 블로커 정정] BILL 게이트 ON + Step3 resume 경로 — BizUnit이 782 실측 맵 밖(미관측)
// 이면 resolveOppAccSeq가 throw해 여전히 F(사유 명시)로 귀결된다(브리프 요구사항 "Step3이 그 수주를
// F로 남기도록"이 resume 경로에서도 동일하게 성립). BizUnit=999는 attemptStep3 단위테스트의 미관측
// BizUnit 케이스와 동일 — 여기서는 run 스코프 캐시(oppAccSeqCache)가 resume 경로에도 동일하게
// 전달되는지까지 함께 확인한다(코드도움 SP EXEC 큐 항목이 정확히 1개만 필요).
test('runInvoiceStep — 그룹 소실 + Step3 resume 후보 있음 + BILL 게이트 ON + 미관측 BizUnit → Step1=R, Step3=F(OppAccSeq 미매핑, 사유 명시)', async () => {
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [{ UMBillType: 8026001 }] }, // _SSLGetExpKindBillType
    { recordset: [{ EvidSeq: 84 }] },         // _SSLGetBillTypeEvid
  );
  const headerRow = {
    InvoiceSeq: 900050, BizUnit: 999, SMExpKind: 8009001, DeptSeq: 885, EmpSeq: 1405, CustSeq: 86810,
    CurrSeq: 1, ExRate: 1, Remark: '', TotCurAmt: 12000, TotVat: 1200, TotAmt: 13200, IsDelvCfm: '1',
  };
  const itemRow = {
    InvoiceSeq: 900050, InvoiceSerl: 1, Qty: 1, Price: 12000, CurAmt: 12000, CurVAT: 1200,
    DomAmt: 12000, DomVAT: 1200, Remark: '', ItemSeq: 604917, UnitSeq: 1, STDUnitSeq: 1, STDQty: 1,
    WHSeq: 265, LotNo: '', SerialNo: '',
  };
  const { pool, remaining } = makeSeqPool([
    { recordset: [{ RunSeq: 121 }] },
    FISCAL_ENTRY,
    EMPTY_BACKLOG_ENTRY,
    { recordset: [] }, // queryResumeCandidates(Step2 후보 없음)
    { recordset: [{ OrderSeq: 555006, InvoiceSeq: 900050, InvoiceNo: 'INV-900050' }] }, // queryBillResumeCandidates
    {}, // logStep(step1, R)
    { recordset: [headerRow] }, // execBillJumpSp _SSLInvoiceJumpQuery
    { recordset: [itemRow] },   // execBillJumpSp _SSLInvoiceItemJumpQuery
    { recordset: [{ AccSeq: 16 }, { AccSeq: 21 }, { AccSeq: 1581 }] }, // fetchOppAccSeqCandidates(resolveOppAccSeq)
    {}, // logStep(step3, F)
    { rowsAffected: [1] }, // closeRun
  ]);
  try {
    await withGates({ invoice: undefined, delv: undefined, bill: 'true' }, async () => {
      const { results } = await runInvoiceStep(pool, [555006], 7, { months: 36 });
      const r = results[0];
      assert.equal(r.status, 'R');
      assert.equal(r.steps[1].step, 3);
      assert.equal(r.steps[1].status, 'F');
      assert.match(r.steps[1].reason, /BizUnit=999/, '사유가 정직하게 명시됨(추측 대신 fail-loud)');
    });
  } finally {
    driver.restore();
  }
  assert.equal(remaining(), 0);
});

test('runInvoiceStep — 잔량>0(target) + INVOICE 게이트 OFF → Step1=S(게이트 스킵), draft/precheck/생성 전혀 미접촉', async () => {
  const backlogRow = {
    OrderSeq: 666001, OrderSerl: 1, OrderNo: 'SO-666001', OrderDate: '20260701', BizUnit: 5, CustName: 'ACME',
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
    OrderSeq: 666002, OrderSerl: 1, OrderNo: 'SO-666002', OrderDate: '20260701', BizUnit: 5, CustName: 'ACME',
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
    OrderSeq: 666003, OrderSerl: 1, OrderNo: 'SO-666003', OrderDate: '20260701', BizUnit: 5, CustName: 'ACME',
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

// ===========================================================================
// [수정 1 — 리뷰 반영] runInvoiceStep — target 수주가 Step1(execInvoiceCreateChain, fake)에서 실제로
// 성공(O)까지 도달한 뒤 attemptStep2(Step2)로 실제 이어지는 통합 테스트.
//
// 리뷰 지적: 이 파일의 기존 테스트는 전부 Step1을 게이트 스킵(S)이나 판정변경(S)에서 멈췄다 —
// draft 조회 → validateDraft → precheckCredit/precheckMinPrice → execInvoiceCreateChain 성공 →
// attemptStep2 실도달 경로를 실행하는 테스트가 0건이었다. 아래는 게이트 INVOICE=ON·DELV=ON
// 조합으로 그 경로를 실제로 태워 Step2 O/F 각각을 확인한다. execInvoiceCreateChain/
// execInvoiceDelvCfmChain 둘 다 installFakeSqlDriver(sql.Transaction/sql.Request 전역 패치)로
// fake — 실 DB 쓰기 없음.
// ===========================================================================

/** execInvoiceCreateChain(ksXmlWrite.mjs) 13스텝 해피패스 큐 — ksXmlWrite.test.mjs
 *  pushInvoiceHappyQueue(§11 실측)와 동일 계약을 이 파일의 fake driver에 재현(라인 1건 고정). */
function pushInvoiceCreateHappyQueue(driver, { invoiceSeq, invoiceNo }) {
  driver.state.queue.push(
    { recordset: [] }, // _SCOMGetCloseTypeQuery
    { recordset: [{ Status: 0, IDX_NO: 1 }] }, // _SCOMCloseCheck
    { recordset: [{ Status: 0, IDX_NO: 1, InvoiceSeq: invoiceSeq, InvoiceNo: invoiceNo }] }, // _SSLInvoiceCheck 채번
    { recordset: [{ Status: 0, IDX_NO: 1, InvoiceSerl: 1 }] }, // _SSLInvoiceItemCheck
    { recordset: [] }, // _SLGWHStockEmpCheck
    { recordset: [] }, // _SSLDeleteInvoiceSum
    { recordset: [] }, // _SSLInvoiceDeleteSalesBill
    { recordset: [] }, // _SCOMConfirmDelete
    { recordset: [{ Status: 0 }] }, // _SSLInvoiceSave
    { recordset: [{ Status: 0 }] }, // _SSLInvoiceItemSave
    { recordset: [] }, // _SSLCreateInvoiceSum
    { recordset: [] }, // _SCOMConfirmCreate
    { recordset: [] }, // _SCOMSourceDailySave
  );
}

// target 배지(WHSeq=782=PARTS_WH_SEQ, availQty>=remainQty, isQty≠'1')로 판정되는 백로그 1행 +
// queryInvoiceDraft가 소비할 점프 헤더/라인 1행 — validateDraft를 통과하도록 HEADER_REQUIRED_KEYS
// (BizUnit/CustSeq/DeptSeq/EmpSeq/CurrSeq)와 CurAmt≠0(isEtcOutKindGuardViolated 회피)만 채운다.
const TARGET_BACKLOG_ROW = {
  OrderSeq: 777001, OrderSerl: 1, OrderNo: 'SO-777001', OrderDate: '20260701', BizUnit: 5, CustName: 'ACME',
  ItemSeq: 7001, ItemNo: 'IT-7001', ItemName: 'Widget', WHSeq: 782, WHName: '부품배관창고',
  IsQty: '0', STDQty: 10, RemainQty: 10, HasDeliveryReq: 0,
};
const TARGET_JUMP_HEADER_ROW = { BizUnit: 100, CustSeq: 5, DeptSeq: 76, EmpSeq: 1547, CurrSeq: 1 };
const TARGET_JUMP_ITEM_ROW = { OrderSeq: 777001, OrderSerl: 1, ItemSeq: 7001, WHSeq: 782, CurAmt: 50000 };

test('runInvoiceStep — [수정1] target 수주 Step1 실제 성공(fake execInvoiceCreateChain) → attemptStep2 실도달 → Step2=O', async () => {
  const driver = installFakeSqlDriver();
  process.env.INVOICE_WRITE_ENABLED = 'true'; // 엔진 게이트(ksXmlWrite.mjs) — SL_PARTS_AUTO_WRITE_INVOICE와 별개
  const invoiceSeq = 900100;
  const invoiceNo = 'INV-900100';
  pushInvoiceCreateHappyQueue(driver, { invoiceSeq, invoiceNo });
  for (let i = 0; i < 7; i += 1) driver.state.queue.push({ recordset: [{ Status: 0 }] }); // 출고확정 7 SP happy
  const delvHeader = {
    InvoiceSeq: invoiceSeq, BizUnit: 5, InvoiceDate: '20260724', DeptSeq: 838, SMSalesCrtKind: 8017002, IsDelvCfm: '0',
  };
  const { pool, remaining } = makeSeqPool([
    { recordset: [{ RunSeq: 110 }] }, // createRun
    FISCAL_ENTRY,
    { recordset: [TARGET_BACKLOG_ROW] }, // queryBacklog
    { recordset: [{ WHSeq: 782, ItemSeq: 7001, AvailQty: 999 }] }, // queryAvailStock
    { recordset: [TARGET_JUMP_HEADER_ROW] }, // execJumpSp _SSLOrderQuery
    { recordset: [TARGET_JUMP_ITEM_ROW] }, // execJumpSp _SSLOrderJumpItemQuery
    { recordset: [] }, // precheckCredit _SSLCustCreditLimitCheck (IsOverCredit 없음 → pass)
    { recordset: [] }, // precheckMinPrice _SSLItemMinPriceCheck (IsMinPrice 없음 → pass)
    {}, // logStep(step1, O)
    { recordset: [delvHeader] }, // _queryInvoiceForDelvCfm 헤더
    { recordset: [{ ItemSeq: 7001 }] }, // _queryInvoiceForDelvCfm 라인
    {}, // attemptStep2 logStep(step2, O)
    {}, // [Phase 4 Task 4] Step2=O → attemptStep3 진입, BILL 게이트 미지정(OFF) → logStep(step3, S)
    { rowsAffected: [1] }, // closeRun
  ]);
  try {
    await withGates({ invoice: 'true', delv: 'true' }, async () => {
      const { results } = await runInvoiceStep(pool, [777001], 7, { months: 36 });
      const r = results[0];
      assert.equal(r.status, 'O', 'Step1이 실제로 O까지 도달(게이트 스킵 아님)');
      assert.equal(r.invoiceSeq, invoiceSeq);
      assert.equal(r.steps.length, 3, '[Phase 4 Task 4] Step1+Step2+Step3 셋 다 시도됨(Step2=O 직후 Step3 진입)');
      assert.equal(r.steps[0].step, 1);
      assert.equal(r.steps[0].status, 'O');
      assert.equal(r.steps[1].step, 2);
      assert.equal(r.steps[1].status, 'O', 'Step2 실도달 + 출고확정 성공');
      assert.equal(r.steps[1].invoiceSeq, invoiceSeq);
      assert.equal(r.steps[2].step, 3);
      assert.equal(r.steps[2].status, 'S', 'BILL 게이트 미지정(OFF) — 게이트 스킵');
    });
    assert.equal(driver.state.calls.length, 20, '생성체인 13 SP + 출고확정 7 SP = 20 전부 실행 (Step3은 게이트 OFF라 SP 미접촉)');
  } finally {
    driver.restore();
    delete process.env.INVOICE_WRITE_ENABLED;
  }
  assert.equal(remaining(), 0, '스크립트된 큐를 정확히 다 소비');
});

test('runInvoiceStep — [수정1] target 수주 Step1 실제 성공 → attemptStep2 실도달 → Step2=F(출고확정 SP 거부)', async () => {
  const driver = installFakeSqlDriver();
  process.env.INVOICE_WRITE_ENABLED = 'true';
  const invoiceSeq = 900200;
  const invoiceNo = 'INV-900200';
  pushInvoiceCreateHappyQueue(driver, { invoiceSeq, invoiceNo });
  driver.state.queue.push({ recordset: [{ Status: 1, Result: '재고통제 위반' }] }); // 출고확정 ord2 즉시 거부
  const delvHeader = {
    InvoiceSeq: invoiceSeq, BizUnit: 5, InvoiceDate: '20260724', DeptSeq: 838, SMSalesCrtKind: 8017002, IsDelvCfm: '0',
  };
  const { pool, remaining } = makeSeqPool([
    { recordset: [{ RunSeq: 111 }] },
    FISCAL_ENTRY,
    { recordset: [TARGET_BACKLOG_ROW] },
    { recordset: [{ WHSeq: 782, ItemSeq: 7001, AvailQty: 999 }] },
    { recordset: [TARGET_JUMP_HEADER_ROW] },
    { recordset: [TARGET_JUMP_ITEM_ROW] },
    { recordset: [] },
    { recordset: [] },
    {}, // logStep(step1, O)
    { recordset: [delvHeader] },
    { recordset: [{ ItemSeq: 7001 }] },
    {}, // attemptStep2 logStep(step2, F)
    { rowsAffected: [1] },
  ]);
  try {
    await withGates({ invoice: 'true', delv: 'true' }, async () => {
      const { results } = await runInvoiceStep(pool, [777001], 7, { months: 36 });
      const r = results[0];
      assert.equal(r.status, 'O', 'Step1은 여전히 O(하위호환 — 최상위 status는 Step1 결과 그대로)');
      assert.equal(r.steps[1].step, 2);
      assert.equal(r.steps[1].status, 'F');
      assert.equal(r.steps[1].reason, '재고통제 위반');
    });
  } finally {
    driver.restore();
    delete process.env.INVOICE_WRITE_ENABLED;
  }
  assert.equal(remaining(), 0);
});

// ===========================================================================
// [수정 2 — 리뷰 반영, Step1 동일 패턴] runInvoiceStep — Step1도 attemptStep2와 동일 함정을 갖고
// 있었다: execInvoiceCreateChain이 성공(commit)한 직후 logStep('O')이 throw하면 바깥 per-order
// catch가 이를 'F'로 재기록했다 — 이 경우 F 결과엔 invoiceSeq/invoiceNo가 실리지 않아 유실되고,
// okCnt 대신 failCnt로 이중 계상되며, attemptStep2(Step2)가 아예 시도되지 않는다(가장 치명적).
// 이 테스트는 수정 전엔 FAIL(RED), 수정 후 PASS(GREEN)한다.
// ===========================================================================

test('runInvoiceStep — [수정2] Step1 execInvoiceCreateChain 성공 후 logStep(O) 자체 실패해도 O로 유지(F 오기록 없음), Step2도 정상 이어서 시도', async () => {
  const driver = installFakeSqlDriver();
  process.env.INVOICE_WRITE_ENABLED = 'true';
  const invoiceSeq = 900300;
  const invoiceNo = 'INV-900300';
  pushInvoiceCreateHappyQueue(driver, { invoiceSeq, invoiceNo });
  const { pool, consumed, remaining } = makeSeqPool([
    { recordset: [{ RunSeq: 112 }] },
    FISCAL_ENTRY,
    { recordset: [TARGET_BACKLOG_ROW] },
    { recordset: [{ WHSeq: 782, ItemSeq: 7001, AvailQty: 999 }] },
    { recordset: [TARGET_JUMP_HEADER_ROW] },
    { recordset: [TARGET_JUMP_ITEM_ROW] },
    { recordset: [] }, // precheckCredit
    { recordset: [] }, // precheckMinPrice
    () => { throw new Error('DB 순간 단절(Step1 O 커밋 후 logStep)'); }, // logStep(step1, O) 자체가 실패
    {}, // attemptStep2(DELV 게이트 OFF) → logStep(step2, S)
    { rowsAffected: [1] }, // closeRun
  ]);
  try {
    await withGates({ invoice: 'true', delv: undefined }, async () => {
      const { results } = await runInvoiceStep(pool, [777001], 7, { months: 36 });
      const r = results[0];
      assert.equal(r.status, 'O', '커밋 성공(chain.ok=true) 이후이므로 logStep 실패와 무관하게 O 유지');
      assert.equal(r.invoiceSeq, invoiceSeq, 'invoiceSeq가 F 결과로 유실되지 않음');
      assert.equal(r.steps.length, 2, 'Step2까지 정상 이어서 시도됨(F 오분류로 조기 중단 안 함)');
      assert.equal(r.steps[0].status, 'O');
      assert.equal(r.steps[1].step, 2);
      assert.equal(r.steps[1].status, 'S');
    });
    const closeRunCall = consumed[consumed.length - 1];
    assert.equal(closeRunCall.inputs.OkCnt, 1, 'okCnt에 정확히 반영(failCnt로 이중계상되지 않음)');
    assert.equal(closeRunCall.inputs.FailCnt, 0);
  } finally {
    driver.restore();
    delete process.env.INVOICE_WRITE_ENABLED;
  }
  assert.equal(remaining(), 0);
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
