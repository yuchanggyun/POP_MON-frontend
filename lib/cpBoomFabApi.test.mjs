// frontend/lib/cpBoomFabApi.test.mjs — 실행: cd frontend && node --test lib/cpBoomFabApi.test.mjs
// DB 미접속 — deps 전량 주입(getPool/requireSession/sameOrigin/fetchUserPgmSecu/isWriteEnabled/withLock/
// exec/execSeq/execQuery/openLedger/assertStdMap). pool이 필요한 케이스(setCreate)도 실 mssql 대신
// 스크립트된 큐를 반환하는 순수 JS 스텁(makePool)만 쓴다 — cpBoomFabWrite.test.mjs의
// installFakeSqlDriver(sql.Transaction/Request 교체)와는 별개 기법(이 파일은 sql 자체를 건드리지 않는다).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  handleModels, handleSets, handleWrite,
} from './cpBoomFabApi.mjs';
import { CP_BOOM_FAB_PGM } from './cpBoomFabWrite.mjs';

// ---------------------------------------------------------------------------
// req/res 스텁
// ---------------------------------------------------------------------------
function makeReq({ method = 'POST', body = {}, query = {}, headers = {} } = {}) {
  return { method, body, query, headers };
}

function makeRes() {
  return {
    statusCode: null,
    headers: {},
    body: undefined,
    setHeader(k, v) { this.headers[k] = v; },
    status(code) { this.statusCode = code; return this; },
    json(obj) { this.body = obj; return this; },
  };
}

/** pool.request().input(...).query(sql) 체인을 흉내내는 순수 JS 스텁 — 호출 순서대로 queue를 소비한다. */
function makePool(queue) {
  const calls = [];
  return {
    __calls: calls,
    request() {
      const inputs = {};
      return {
        input(name, value) { inputs[name] = value; return this; },
        async query(sqlText) {
          calls.push({ sqlText, inputs: { ...inputs } });
          if (queue.length === 0) throw new Error(`makePool: 스크립트된 결과 없음 (${sqlText})`);
          const next = queue.shift();
          if (next.error) throw next.error;
          return next;
        },
      };
    },
  };
}

/** handleWrite용 기본 deps — 개별 테스트가 필요한 항목만 override한다. */
function baseWriteDeps(overrides = {}) {
  const calls = { exec: [], execSeq: [], execQuery: [], ledgerNotes: [] };
  const deps = {
    sameOrigin: () => true,
    isWriteEnabled: () => true,
    requireSession: () => ({ userSeq: 603 }),
    fetchUserPgmSecu: async () => new Map([
      [CP_BOOM_FAB_PGM.items, '1'],
      [CP_BOOM_FAB_PGM.set, '1'],
      [CP_BOOM_FAB_PGM.serials, '1'],
    ]),
    withLock: async (fn) => fn(),
    getPool: async () => makePool([]),
    exec: async (pool, action, rows, userSeq, opts) => {
      calls.exec.push({ action, rows, userSeq, opts });
      return { ok: true, rows: [{ Status: 0 }] };
    },
    execSeq: async (pool, steps, userSeq, opts) => {
      calls.execSeq.push({ steps, userSeq, opts });
      return { ok: true, rows: [{ Status: 0 }], steps: [] };
    },
    execQuery: async (pool, sp, fields, opts) => {
      calls.execQuery.push({ sp, fields, opts });
      return [{ Sort: 0, ItemNo: 'X#0001' }];
    },
    // note()는 기록형(no-op이면 거부 시 원장 흔적이 사라져도 테스트가 초록으로 통과한다 — T5 재리뷰 N-11).
    openLedger: () => ({ path: 'fake/ledger.jsonl', record() {}, note(o) { calls.ledgerNotes.push(o); } }),
    assertStdMap: async () => {},
    ...overrides,
  };
  return { deps, calls };
}

const VALID_STD_MAP = { S01: 1176, S02: 1177, S03: 1178, S04: 1179, S05: 1180, S06: 1181 };

/** isDevDb() 가 읽는 DB_HOST/DB_SERVER 를 일시 조작한다 — ksXmlDevGate.test.mjs withHost() 동형(리뷰
 * I-1 조치 지시: isDevDb() 스텁·제어 방식을 그대로 따르라). handleWrite 는 비동기라 fn 완료까지 기다린
 * 뒤에 원복해야 한다(그렇지 않으면 내부 isDevDb() 호출 시점에 이미 env 가 되돌아가 있을 수 있다). */
async function withHost(host, fn) {
  const prevHost = process.env.DB_HOST;
  const prevServer = process.env.DB_SERVER;
  if (host === undefined) { delete process.env.DB_HOST; delete process.env.DB_SERVER; }
  else { process.env.DB_HOST = host; delete process.env.DB_SERVER; }
  try { return await fn(); } finally {
    if (prevHost === undefined) delete process.env.DB_HOST; else process.env.DB_HOST = prevHost;
    if (prevServer === undefined) delete process.env.DB_SERVER; else process.env.DB_SERVER = prevServer;
  }
}
const PROD_HOST = '172.18.100.206';
const DEV_HOST = '172.18.100.71';

// ---------------------------------------------------------------------------
// 가드 순서
// ---------------------------------------------------------------------------

test('handleWrite — GET 은 405(POST만 허용)', async () => {
  const { deps } = baseWriteDeps();
  const req = makeReq({ method: 'GET' });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 405);
  assert.equal(res.body.code, 'METHOD');
  assert.equal(res.headers.Allow, 'POST');
});

test('handleWrite — sameOrigin 실패는 403 ORIGIN(다른 가드보다 먼저)', async () => {
  const { deps } = baseWriteDeps({ sameOrigin: () => false });
  const req = makeReq({ body: { action: 'items', payload: { boomCode: 'CP56CXN-BOOM', modelName: 'CP56CXN', modelSeq: 20019999 } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, 'ORIGIN');
});

test('handleWrite — 게이트 OFF 는 403 GATE_OFF(세션·바디 검증보다 먼저)', async () => {
  const { deps, calls } = baseWriteDeps({ isWriteEnabled: () => false, requireSession: () => { throw new Error('호출되면 안 됨'); } });
  const req = makeReq({ body: { action: 'items', payload: {} } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, 'GATE_OFF');
  assert.equal(calls.exec.length, 0);
});

test('handleWrite — 세션 없음은 401 NO_SESSION', async () => {
  const { deps } = baseWriteDeps({ requireSession: () => null });
  const req = makeReq({ body: { action: 'items', payload: { boomCode: 'CP56CXN-BOOM', modelName: 'CP56CXN', modelSeq: 20019999 } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.code, 'NO_SESSION');
});

// ---------------------------------------------------------------------------
// body 검증(400 BAD_PARAM, DB 무접촉)
// ---------------------------------------------------------------------------

test('handleWrite — action 없음/미지원은 400 BAD_PARAM(DB 무접촉)', async () => {
  const { deps, calls } = baseWriteDeps();
  const req = makeReq({ body: { payload: {} } }); // action 필드 자체가 없음
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, 'BAD_PARAM');
  assert.equal(calls.exec.length + calls.execSeq.length, 0);
});

test('handleWrite — serialsDelete itemSeqs 65개는 400 BAD_PARAM(상한 64, DB 무접촉)', async () => {
  const { deps, calls } = baseWriteDeps();
  const itemSeqs = Array.from({ length: 65 }, (_, i) => 2000 + i);
  const req = makeReq({ body: { action: 'serialsDelete', payload: { itemSeqs } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, 'BAD_PARAM');
  assert.equal(calls.exec.length, 0);
});

test('handleWrite — items boomCode 형식 위반(기종 접두 불일치)은 400 BAD_PARAM(DB 무접촉)', async () => {
  const { deps, calls } = baseWriteDeps();
  const req = makeReq({ body: { action: 'items', payload: { boomCode: 'XYZ-BOOM', modelName: 'CP56CXN', modelSeq: 20019999 } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, 'BAD_PARAM');
  assert.match(res.body.error, /불일치|형식/);
  assert.equal(calls.exec.length, 0);
});

// ---------------------------------------------------------------------------
// 화면권한 대조
// ---------------------------------------------------------------------------

test('handleWrite — 권한 "2"(읽기전용)는 403 READONLY', async () => {
  const { deps } = baseWriteDeps({
    fetchUserPgmSecu: async () => new Map([[CP_BOOM_FAB_PGM.items, '2']]),
  });
  const req = makeReq({ body: { action: 'items', payload: { boomCode: 'CP56CXN-BOOM', modelName: 'CP56CXN', modelSeq: 20019999 } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, 'READONLY');
});

test('handleWrite — 권한 미부여는 403 NO_PGM_PERM', async () => {
  const { deps } = baseWriteDeps({ fetchUserPgmSecu: async () => new Map() });
  const req = makeReq({ body: { action: 'items', payload: { boomCode: 'CP56CXN-BOOM', modelName: 'CP56CXN', modelSeq: 20019999 } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, 'NO_PGM_PERM');
});

// ---------------------------------------------------------------------------
// in-flight 락
// ---------------------------------------------------------------------------

test('handleWrite — withLock 이 BUSY 를 반환하면 409(exec 미호출)', async () => {
  const { deps, calls } = baseWriteDeps({
    withLock: async () => ({ ok: false, code: 'BUSY', message: '다른 저장이 실행 중입니다' }),
  });
  const req = makeReq({ body: { action: 'items', payload: { boomCode: 'CP56CXN-BOOM', modelName: 'CP56CXN', modelSeq: 20019999 } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.code, 'BUSY');
  assert.equal(calls.exec.length, 0);
});

// ---------------------------------------------------------------------------
// setCreate — EXISTS·dryRun 전달
// ---------------------------------------------------------------------------

test('handleWrite — setCreate 는 기존 세트가 있으면 409 EXISTS(modelSeq 정합·assertStdMap 통과 후, execSeq 미호출)', async () => {
  const pool = makePool([
    { recordset: [{}] }, // [I-2] modelSeq↔boomCode -BOOM 마스터 정합: 일치
    { recordset: [{ Seq: 999 }] }, // 선점검사: 이미 존재
  ]);
  const { deps, calls } = baseWriteDeps({ getPool: async () => pool });
  const req = makeReq({
    body: {
      action: 'setCreate',
      payload: { modelSeq: 20019999, boomCode: 'CP56CXN-BOOM', modelName: 'CP56CXN', stdMap: VALID_STD_MAP },
    },
  });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.code, 'EXISTS');
  assert.equal(calls.execSeq.length, 0);
  // T5 재리뷰 N-11 — tx 전 거부도 원장에 {stage, code} 로 남는지 단언(3경로 중 EXISTS).
  assert.equal(calls.ledgerNotes.length, 1);
  assert.equal(calls.ledgerNotes[0].stage, 'setCreate');
  assert.equal(calls.ledgerNotes[0].code, 'EXISTS');
});

test('handleWrite — setCreate dryRun:true 는 execSeq 에 opts.dryRun=true 로 전달된다', async () => {
  const pool = makePool([
    { recordset: [{}] }, // [I-2] modelSeq↔boomCode -BOOM 마스터 정합: 일치
    { recordset: [] }, // 선점검사: 없음
    ...Array.from({ length: 8 }, (_, i) => ({ recordset: [{ ItemSeq: 88001 + i }] })), // 품목 8건(기종품번1+공정품목7) 전부 발견
  ]);
  const { deps, calls } = baseWriteDeps({ getPool: async () => pool });
  const req = makeReq({
    body: {
      action: 'setCreate',
      dryRun: true,
      payload: { modelSeq: 20019999, boomCode: 'CP56CXN-BOOM', modelName: 'CP56CXN', stdMap: VALID_STD_MAP },
    },
  });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 200);
  assert.equal(calls.execSeq.length, 1);
  assert.equal(calls.execSeq[0].opts.dryRun, true, 'execSeq 가 dryRun:true 를 받아야 한다');
  assert.equal(calls.execSeq[0].steps.length, 2);
  assert.equal(calls.execSeq[0].steps[0].action, 'setM');
  assert.equal(calls.execSeq[0].steps[1].action, 'setD');
  assert.equal(typeof calls.execSeq[0].steps[1].rowsFn, 'function', 'setD 스텝은 rowsFn(이전 스텝 Seq 의존)이어야 한다');
});

// ---------------------------------------------------------------------------
// setCreate — modelSeq ↔ boomCode '-BOOM' 마스터 정합(P3 최종리뷰 I-2) — red-green
// ---------------------------------------------------------------------------

test('handleWrite — setCreate modelSeq 가 boomCode 의 -BOOM 마스터를 가리키지 않으면 400 MODEL_MISMATCH(existsReq 미도달, RED)', async () => {
  const pool = makePool([
    { recordset: [] }, // [I-2] _TDAUMinor 정합 조회: 0행(완제품 MinorSeq 등 불일치)
  ]);
  const { deps, calls } = baseWriteDeps({ getPool: async () => pool });
  const req = makeReq({
    body: {
      action: 'setCreate',
      // 회차16~18 재현(완제품 기종 MinorSeq 20012407)과 동형 — 가드 도입 이후 거부되는 것이 의도된 결과.
      payload: { modelSeq: 20012407, boomCode: 'CP21ZX-BOOM', modelName: 'CP21ZX', stdMap: VALID_STD_MAP },
    },
  });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, 'MODEL_MISMATCH');
  assert.equal(calls.execSeq.length, 0);
  // existsReq(선점검사, Evdm_TPDProcItemAutoSetM)로 진행되면 안 된다(pool.__calls 의 나머지 1건은
  // rejectWithLedger 가 여는 원장의 ident 조회 — makePool 큐가 비어 던지는 오류를 openWriteLedger 가
  // 흡수한다, 실쓰기 대상 테이블이 아니다).
  assert.ok(
    !pool.__calls.some((c) => /Evdm_TPDProcItemAutoSetM|_TDAItem/.test(c.sqlText)),
    'existsReq/품목조회로 진행되면 안 된다',
  );
  assert.equal(calls.ledgerNotes.length, 1);
  assert.equal(calls.ledgerNotes[0].stage, 'setCreate');
  assert.equal(calls.ledgerNotes[0].code, 'MODEL_MISMATCH');
});

test('handleWrite — setCreate modelSeq 가 boomCode 의 -BOOM 마스터와 일치하면 정합 검사를 통과해 execSeq 까지 도달한다(GREEN)', async () => {
  const pool = makePool([
    { recordset: [{}] }, // [I-2] _TDAUMinor 정합 조회: 일치
    { recordset: [] }, // 선점검사: 없음
    ...Array.from({ length: 8 }, (_, i) => ({ recordset: [{ ItemSeq: 88001 + i }] })), // 품목 8건(기종품번1+공정품목7) 전부 발견
  ]);
  const { deps, calls } = baseWriteDeps({ getPool: async () => pool });
  const req = makeReq({
    body: {
      action: 'setCreate',
      payload: { modelSeq: 20013818, boomCode: 'CP21ZX-BOOM', modelName: 'CP21ZX', stdMap: VALID_STD_MAP },
    },
  });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.equal(calls.execSeq.length, 1);
});

// ---------------------------------------------------------------------------
// setCreate — stdMap 키 화이트리스트(P3 T3 리뷰 I-1) — red-green
// ---------------------------------------------------------------------------

test('handleWrite — setCreate stdMap 에 리터럴 키("683")를 실으면 운영(DB_HOST 미설정)에서 400 BAD_PARAM(DB 무접촉, RED)', async () => {
  const { deps, calls } = baseWriteDeps();
  const req = makeReq({
    body: {
      action: 'setCreate',
      payload: {
        modelSeq: 20019999, boomCode: 'CP56CXN-BOOM', modelName: 'CP56CXN',
        stdMap: { ...VALID_STD_MAP, 683: 999999 },
      },
    },
  });
  const res = makeRes();
  await withHost(undefined, () => handleWrite(req, res, deps));
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, 'BAD_PARAM');
  assert.match(res.body.error, /허용되지 않은 키/);
  assert.equal(calls.execSeq.length, 0, 'BAD_PARAM 이면 execSeq(DB 쓰기 경로)가 호출되면 안 된다');
});

test('handleWrite — setCreate stdMap 에 리터럴 키("683")를 실으면 운영 호스트(.206)에서도 400 BAD_PARAM(RED)', async () => {
  const { deps, calls } = baseWriteDeps();
  const req = makeReq({
    body: {
      action: 'setCreate',
      payload: {
        modelSeq: 20019999, boomCode: 'CP56CXN-BOOM', modelName: 'CP56CXN',
        stdMap: { ...VALID_STD_MAP, 1843: 1504 },
      },
    },
  });
  const res = makeRes();
  await withHost(PROD_HOST, () => handleWrite(req, res, deps));
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, 'BAD_PARAM');
  assert.equal(calls.execSeq.length, 0);
});

test('handleWrite — setCreate stdMap 리터럴 키는 개발 DB(.71)에서는 통과(BAD_PARAM 아님, execSeq 까지 도달) — GREEN', async () => {
  const pool = makePool([
    { recordset: [{}] }, // [I-2] modelSeq↔boomCode -BOOM 마스터 정합: 일치
    { recordset: [] }, // 선점검사: 없음
    ...Array.from({ length: 8 }, (_, i) => ({ recordset: [{ ItemSeq: 88001 + i }] })), // 품목 8건(기종품번1+공정품목7) 전부 발견
  ]);
  const { deps, calls } = baseWriteDeps({ getPool: async () => pool });
  const req = makeReq({
    body: {
      action: 'setCreate',
      payload: {
        modelSeq: 20019999, boomCode: 'CP56CXN-BOOM', modelName: 'CP56CXN',
        stdMap: { ...VALID_STD_MAP, 683: 999999, 1843: 1504 },
      },
    },
  });
  const res = makeRes();
  await withHost(DEV_HOST, () => handleWrite(req, res, deps));
  assert.notEqual(res.body?.code, 'BAD_PARAM', JSON.stringify(res.body));
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.equal(calls.execSeq.length, 1);
});

test('handleWrite — setCreate stdMap 에 비숫자 여분 키("foo")는 개발 DB 에서도 400 BAD_PARAM(리터럴 패턴 아님)', async () => {
  const { deps, calls } = baseWriteDeps();
  const req = makeReq({
    body: {
      action: 'setCreate',
      payload: {
        modelSeq: 20019999, boomCode: 'CP56CXN-BOOM', modelName: 'CP56CXN',
        stdMap: { ...VALID_STD_MAP, foo: 999 },
      },
    },
  });
  const res = makeRes();
  await withHost(DEV_HOST, () => handleWrite(req, res, deps));
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, 'BAD_PARAM');
  assert.equal(calls.execSeq.length, 0);
});

// ---------------------------------------------------------------------------
// setDelete — FactUnit 스코프 가드(T5 재리뷰 I-5, 리드 결정 — 채택)
// ---------------------------------------------------------------------------

test('handleWrite — setDelete 는 타 FactUnit(스코프 밖) seq 면 400 OUT_OF_SCOPE(execSeq 미호출, I-5)', async () => {
  const pool = makePool([
    { recordset: [] }, // 헤더 스코프 조회: FactUnit=2 로 seq 조회 → 0행(타 FactUnit 또는 부재)
  ]);
  const { deps, calls } = baseWriteDeps({ getPool: async () => pool });
  const req = makeReq({ body: { action: 'setDelete', payload: { seq: 999 } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, 'OUT_OF_SCOPE');
  assert.equal(calls.execSeq.length, 0);
  assert.equal(calls.ledgerNotes.length, 1);
  assert.equal(calls.ledgerNotes[0].stage, 'setDelete');
  assert.equal(calls.ledgerNotes[0].code, 'OUT_OF_SCOPE');
});

test('handleWrite — setDelete 는 FactUnit=2 스코프 세트면 execSeq 를 setD→setM 순서로 호출한다(정상경로, I-6)', async () => {
  const dRows = Array.from({ length: 8 }, (_, i) => ({ Serl: i + 1 }));
  const pool = makePool([
    { recordset: [{ Seq: 17 }] }, // 헤더 스코프 조회: FactUnit=2 로 seq 조회 → 1행(스코프 안 — 정상 세트)
    { recordset: dRows }, // 현재 D 행 조회: 8행
  ]);
  const { deps, calls } = baseWriteDeps({ getPool: async () => pool });
  const req = makeReq({ body: { action: 'setDelete', payload: { seq: 17 } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
  assert.equal(calls.execSeq.length, 1, '스코프 게이트가 정상 세트를 막지 않고 체인까지 도달해야 한다');
  const { steps } = calls.execSeq[0];
  assert.equal(steps.length, 2);
  assert.equal(steps[0].action, 'setD');
  assert.equal(steps[0].rows.length, 8);
  assert.deepEqual(steps[0].rows[0], { WorkingTag: 'D', Status: 0, Seq: 17, Serl: 1 });
  assert.deepEqual(steps[0].rows[7], { WorkingTag: 'D', Status: 0, Seq: 17, Serl: 8 });
  assert.equal(steps[1].action, 'setM');
  assert.deepEqual(steps[1].rows, [{ WorkingTag: 'D', Status: 0, Seq: 17 }]);
});

// ---------------------------------------------------------------------------
// serials — 조회 0행
// ---------------------------------------------------------------------------

test('handleWrite — serials 조회 0행은 400 NO_QUERY_ROWS(exec 미호출)', async () => {
  const { deps, calls } = baseWriteDeps({ execQuery: async () => [] });
  // 4자리 형식(SERIAL_RE)을 통과하는 유효 payload — I-1 가드 도입 이후 '1'/'2' 는 그 자체로 400 BAD_PARAM.
  const req = makeReq({ body: { action: 'serials', payload: { seq: 17, serialFrom: '0001', serialTo: '0002' } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, 'NO_QUERY_ROWS');
  assert.equal(calls.exec.length, 0);
});

// ---------------------------------------------------------------------------
// serials — serialFrom/serialTo 형식·범위·상한(P3 최종리뷰 I-1) — DB 무접촉(payload 검증 단계)
// ---------------------------------------------------------------------------

test('handleWrite — serials serialFrom/serialTo 가 4자리 숫자가 아니면 400 BAD_PARAM(DB 무접촉, RED)', async () => {
  const { deps, calls } = baseWriteDeps();
  const req = makeReq({ body: { action: 'serials', payload: { seq: 17, serialFrom: '1', serialTo: '2' } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, 'BAD_PARAM');
  assert.match(res.body.error, /4자리/);
  assert.equal(calls.execQuery.length, 0);
});

test('handleWrite — serials serialFrom > serialTo(범위 역전)는 400 BAD_PARAM(DB 무접촉)', async () => {
  const { deps, calls } = baseWriteDeps();
  const req = makeReq({ body: { action: 'serials', payload: { seq: 17, serialFrom: '0009', serialTo: '0001' } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, 'BAD_PARAM');
  assert.match(res.body.error, /역전/);
  assert.equal(calls.execQuery.length, 0);
});

test('handleWrite — serials 9호기(0001~0009, UI 상한 8호기=floor(64/8) 초과)는 400 BAD_PARAM(서버가 UI 상한 강제, RED)', async () => {
  const { deps, calls } = baseWriteDeps();
  const req = makeReq({ body: { action: 'serials', payload: { seq: 17, serialFrom: '0001', serialTo: '0009' } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, 'BAD_PARAM');
  assert.match(res.body.error, /최대 호기 수/);
  assert.equal(calls.execQuery.length, 0);
});

test('handleWrite — serials 정확히 8호기(경계값 floor(64/8))는 통과해 execQuery 까지 도달한다(GREEN)', async () => {
  const { deps, calls } = baseWriteDeps();
  const req = makeReq({ body: { action: 'serials', payload: { seq: 17, serialFrom: '0001', serialTo: '0008' } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.equal(calls.execQuery.length, 1);
});

// ---------------------------------------------------------------------------
// serialsDelete — 응답 패스스루
// ---------------------------------------------------------------------------

test('handleWrite — serialsDelete 응답에 Deleted_* 컬럼이 그대로 패스스루된다', async () => {
  const okRows = [{
    WorkingTag: 'D', Status: 0, ItemSeq: 2001, Deleted_TDAItem: 1, Deleted_TPDBOM_parent: 0,
  }];
  const pool = makePool([
    { recordset: [{ ItemSeq: 2001, ItemNo: 'CPPOP-CP56CXN-BOOM-0001#0001' }] }, // 스코프 가드: CPPOP+'#' 보유
  ]);
  const { deps } = baseWriteDeps({
    getPool: async () => pool,
    exec: async () => ({ ok: true, rows: okRows }),
  });
  const req = makeReq({ body: { action: 'serialsDelete', payload: { itemSeqs: [2001] } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
  assert.deepEqual(res.body.rows, okRows);
  assert.equal(res.body.rows[0].Deleted_TDAItem, 1);
  // [P3 T1 F-6] 응답에는 원장 파일 경로가 아니라 기록 여부(불리언)만 실린다 — 경로는 서버 로그에만.
  assert.equal(res.body.ledger, true);
});

test('handleWrite — serialsDelete 는 "#" 없는(호기 아닌) 품목이 있으면 400 OUT_OF_SCOPE(exec 미호출, I-1)', async () => {
  const pool = makePool([
    { recordset: [{ ItemSeq: 2001, ItemNo: 'CPPOP-CP56CXN-BOOM-0001' }] }, // '#' 없음 — 호기 품목 아님
  ]);
  const { deps, calls } = baseWriteDeps({ getPool: async () => pool });
  const req = makeReq({ body: { action: 'serialsDelete', payload: { itemSeqs: [2001] } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, 'OUT_OF_SCOPE');
  assert.equal(calls.exec.length, 0);
  // T5 재리뷰 N-11 — tx 전 거부도 원장에 {stage, code} 로 남는지 단언(3경로 중 OUT_OF_SCOPE).
  assert.equal(calls.ledgerNotes.length, 1);
  assert.equal(calls.ledgerNotes[0].stage, 'serialsDelete');
  assert.equal(calls.ledgerNotes[0].code, 'OUT_OF_SCOPE');
});

// ---------------------------------------------------------------------------
// rollbackItems — 행 모양 + CPPOP 스코프 가드(I-1)
// ---------------------------------------------------------------------------

test('handleWrite — rollbackItems 는 items 체인에 {WorkingTag:D,Status:0,ItemSeq} 행을 만들어 전달한다', async () => {
  const pool = makePool([
    { recordset: [
      { ItemSeq: 2001, ItemNo: 'CPPOP-CP56CXN-BOOM-0001' },
      { ItemSeq: 2002, ItemNo: 'CPPOP-CP56CXN-BOOM-0002' },
    ] },
  ]);
  const { deps, calls } = baseWriteDeps({ getPool: async () => pool });
  const req = makeReq({ body: { action: 'rollbackItems', payload: { itemSeqs: [2001, 2002] } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 200);
  assert.equal(calls.exec.length, 1);
  assert.equal(calls.exec[0].action, 'items');
  assert.deepEqual(calls.exec[0].rows, [
    { WorkingTag: 'D', Status: 0, ItemSeq: 2001 },
    { WorkingTag: 'D', Status: 0, ItemSeq: 2002 },
  ]);
});

test('handleWrite — rollbackItems 는 부재 ItemSeq 가 있으면 400 ITEMS_MISSING(exec 미호출, I-1)', async () => {
  const pool = makePool([
    { recordset: [{ ItemSeq: 2001, ItemNo: 'CPPOP-CP56CXN-BOOM-0001' }] }, // 2002 는 조회 결과에 없음(부재)
  ]);
  const { deps, calls } = baseWriteDeps({ getPool: async () => pool });
  const req = makeReq({ body: { action: 'rollbackItems', payload: { itemSeqs: [2001, 2002] } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, 'ITEMS_MISSING');
  assert.equal(calls.exec.length, 0);
  // T5 재리뷰 N-11 — tx 전 거부도 원장에 {stage, code} 로 남는지 단언(3경로 중 ITEMS_MISSING).
  assert.equal(calls.ledgerNotes.length, 1);
  assert.equal(calls.ledgerNotes[0].stage, 'rollbackItems');
  assert.equal(calls.ledgerNotes[0].code, 'ITEMS_MISSING');
});

test('handleWrite — rollbackItems 는 CPPOP 접두가 아닌 품목이 있으면 400 OUT_OF_SCOPE(exec 미호출, I-1)', async () => {
  const pool = makePool([
    { recordset: [
      { ItemSeq: 2001, ItemNo: 'CPPOP-CP56CXN-BOOM-0001' },
      { ItemSeq: 3001, ItemNo: 'SL-OTHER-0001' }, // 스코프 밖(타 화면 품목)
    ] },
  ]);
  const { deps, calls } = baseWriteDeps({ getPool: async () => pool });
  const req = makeReq({ body: { action: 'rollbackItems', payload: { itemSeqs: [2001, 3001] } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, 'OUT_OF_SCOPE');
  assert.equal(calls.exec.length, 0);
});

// ---------------------------------------------------------------------------
// items — 정상 경로(참고, 응답 200)
// ---------------------------------------------------------------------------

test('handleWrite — items 정상 경로는 200, exec("items", ...) 호출', async () => {
  // [2026-09-05] doItems 도 modelSeq↔boomCode '-BOOM' 마스터 정합을 조회한다(setCreate 와 동형) —
  // 큐 선두 1건이 그 대조 결과다(일치).
  const { deps, calls } = baseWriteDeps({ getPool: async () => makePool([{ recordset: [{}] }]) });
  const req = makeReq({ body: { action: 'items', payload: { boomCode: 'CP56CXN-BOOM', modelName: 'CP56CXN', modelSeq: 20019999 } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 200);
  assert.equal(calls.exec.length, 1);
  assert.equal(calls.exec[0].action, 'items');
  assert.equal(calls.exec[0].rows.length, 8); // 기종 품번 1 + 공정품목 7
  assert.equal(calls.exec[0].userSeq, 603);
});

// ---------------------------------------------------------------------------
// throw → 500
// ---------------------------------------------------------------------------

test('handleWrite — items 의 modelSeq 가 boomCode 의 -BOOM 마스터가 아니면 400 MODEL_MISMATCH(exec 미호출)', async () => {
  // [2026-09-05] 품목의 기종(_TDAItem.ModelSeq)은 한때 상수 20013950(=ECP77CS)이 박혀 있어 어느 기종을
  // 등록하든 전부 ECP77CS 로 태깅됐다. Check SP 는 LEFT(UMItemClassS,4)='2001'(기종 대분류)만 보므로
  // 다른 기종의 MinorSeq 도 통과한다 — 서버가 정합을 강제하지 않으면 조용히 잘못 들어간다.
  const pool = makePool([{ recordset: [] }]); // 정합 대조: 불일치(0행)
  const { deps, calls } = baseWriteDeps({ getPool: async () => pool });
  const req = makeReq({ body: { action: 'items', payload: { boomCode: 'CP56CXN-BOOM', modelName: 'CP56CXN', modelSeq: 20019999 } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, 'MODEL_MISMATCH');
  assert.equal(calls.exec.length, 0, '정합 실패 시 실쓰기 체인은 호출되지 않아야 한다');
});

test('handleWrite — exec 이 rollbackFailed 예외를 던지면 500 ROLLBACK_FAILED', async () => {
  const err = new Error('연결 끊김'); err.rollbackFailed = true;
  const { deps } = baseWriteDeps({
    exec: async () => { throw err; },
    getPool: async () => makePool([{ recordset: [{}] }]), // 위와 동일 — 정합 대조 통과
  });
  const req = makeReq({ body: { action: 'items', payload: { boomCode: 'CP56CXN-BOOM', modelName: 'CP56CXN', modelSeq: 20019999 } } });
  const res = makeRes();
  const origError = console.error;
  console.error = () => {};
  try {
    await handleWrite(req, res, deps);
  } finally {
    console.error = origError;
  }
  assert.equal(res.statusCode, 500);
  assert.equal(res.body.code, 'ROLLBACK_FAILED');
});

// ---------------------------------------------------------------------------
// GET /models, /sets
// ---------------------------------------------------------------------------

test('handleModels — POST 는 405', async () => {
  const req = makeReq({ method: 'POST' });
  const res = makeRes();
  await handleModels(req, res, { getPool: async () => makePool([]) });
  assert.equal(res.statusCode, 405);
  assert.equal(res.body.code, 'METHOD');
});

test('handleModels — model 파라미터 없으면 template=null, models 는 SELECT 결과 그대로', async () => {
  const pool = makePool([{ recordset: [{ MinorSeq: 20019999, MinorName: 'CP56CXN-BOOM' }] }]);
  const req = makeReq({ method: 'GET' });
  const res = makeRes();
  await handleModels(req, res, { getPool: async () => pool });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
  assert.deepEqual(res.body.models, [{ MinorSeq: 20019999, MinorName: 'CP56CXN-BOOM' }]);
  assert.equal(res.body.template, null);
});

test('handleModels — model 파라미터가 있으면 템플릿 조회를 1회 더 실행', async () => {
  const pool = makePool([
    { recordset: [] },
    { recordset: [{ ItemSeq: 77001, ItemNo: 'CP56CXN-BOOM ASSY' }] },
  ]);
  const req = makeReq({ method: 'GET', query: { model: 'CP56CXN' } });
  const res = makeRes();
  await handleModels(req, res, { getPool: async () => pool });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.template, { ItemSeq: 77001, ItemNo: 'CP56CXN-BOOM ASSY' });
  assert.equal(pool.__calls.length, 2);
});

test('handleSets — modelSeq 없으면 400 BAD_PARAM', async () => {
  const req = makeReq({ method: 'GET', query: {} });
  const res = makeRes();
  await handleSets(req, res, { getPool: async () => makePool([]) });
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, 'BAD_PARAM');
});

test('handleSets — 세트가 없으면 setM=null, rows=[](상세 조회를 시도하지 않음)', async () => {
  const pool = makePool([{ recordset: [] }]);
  const req = makeReq({ method: 'GET', query: { modelSeq: '20019999' } });
  const res = makeRes();
  await handleSets(req, res, { getPool: async () => pool });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.setM, null);
  assert.deepEqual(res.body.rows, []);
  assert.equal(pool.__calls.length, 1, '상세 조회는 시도되면 안 된다');
});

test('handleSets — 세트가 있으면 setM + 상세 rows 를 함께 반환', async () => {
  const pool = makePool([
    { recordset: [{ Seq: 17, FactUnit: 2, ModelSeq: 20019999 }] },
    { recordset: [{ Serl: 1, Sort: 0, ItemSeq: 1001, ItemNo: 'A', ItemName: 'B', AssetSeq: 4, ProcTypeSeq: 683, ProcTypeName: 'C' }] },
  ]);
  const req = makeReq({ method: 'GET', query: { modelSeq: '20019999' } });
  const res = makeRes();
  await handleSets(req, res, { getPool: async () => pool });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.setM, { Seq: 17, FactUnit: 2, ModelSeq: 20019999 });
  assert.equal(res.body.rows.length, 1);
  assert.equal(res.body.rows[0].ItemNo, 'A');
});

// ---------------------------------------------------------------------------
// GET /items — 새로고침 후 품목 등록 상태 복원(2026-09-05 canary 실사고)
// ---------------------------------------------------------------------------
import { handleItems } from './cpBoomFabApi.mjs';

test('handleItems — GET 외 405', async () => {
  const req = makeReq({ method: 'POST', query: { boomCode: 'CP56CXN-BOOM' } });
  const res = makeRes();
  await handleItems(req, res, { getPool: async () => makePool([]) });
  assert.equal(res.statusCode, 405);
});

test('handleItems — boomCode 형식 위반은 400 BAD_PARAM(DB 무접촉)', async () => {
  const pool = makePool([]);
  for (const bad of [undefined, '', 'CP56%', 'CP56_X', 'CP[56]', '-BOOM', 'BOOM-']) {
    const res = makeRes();
    await handleItems(makeReq({ method: 'GET', query: { boomCode: bad } }), res, { getPool: async () => pool });
    assert.equal(res.statusCode, 400, `boomCode=${JSON.stringify(bad)}`);
    assert.equal(res.body.code, 'BAD_PARAM');
  }
  assert.equal(pool.__calls.length, 0, '형식 위반은 DB 에 닿지 않아야 한다');
});

test('handleItems — CPPOP-{boomCode}-% 접두로 스코프 고정, rows 그대로 반환', async () => {
  const rows = [{ ItemSeq: 1, ItemNo: 'CPPOP-CP56CXN-BOOM-0001', ItemName: 'x', AssetSeq: 4 }];
  const pool = makePool([{ recordset: rows }]);
  const res = makeRes();
  await handleItems(makeReq({ method: 'GET', query: { boomCode: 'CP56CXN-BOOM' } }), res, { getPool: async () => pool });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { ok: true, rows });
  const call = pool.__calls[0];
  assert.match(call.sqlText, /_TDAItem/);
  assert.match(call.sqlText, /LIKE @prefix/);
  assert.equal(call.inputs?.prefix, 'CPPOP-CP56CXN-BOOM-%');
  assert.equal(call.inputs?.boomCode, 'CP56CXN-BOOM');
  assert.match(call.sqlText, /ItemNo = @boomCode/, 'Sort0 제품(품번=기종코드)도 복원 대상');
});

// ---------------------------------------------------------------------------
// GET /std-map — 표준 6유형을 이름으로 서버 해석(원장 붙여넣기 대체, 2026-09-05)
// ---------------------------------------------------------------------------
import { handleStdMap } from './cpBoomFabApi.mjs';
import { STD_NAMES_EXPECTED } from './cpBoomFabWrite.mjs';

const STD_ROWS_OK = Object.entries(STD_NAMES_EXPECTED).map(([k, name], i) => ({ ProcTypeSeq: 1978 + i, ProcTypeName: name }));

test('handleStdMap — GET 외 405', async () => {
  const res = makeRes();
  await handleStdMap(makeReq({ method: 'POST' }), res, { getPool: async () => makePool([]) });
  assert.equal(res.statusCode, 405);
});

test('handleStdMap — 6종 전부 해석되면 {stdMap, names}, 이름은 파라미터로 바인딩', async () => {
  const pool = makePool([{ recordset: STD_ROWS_OK }]);
  const res = makeRes();
  await handleStdMap(makeReq({ method: 'GET' }), res, { getPool: async () => pool });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
  assert.deepEqual(Object.keys(res.body.stdMap).sort(), ['S01', 'S02', 'S03', 'S04', 'S05', 'S06']);
  assert.equal(res.body.stdMap.S01, 1978);
  assert.equal(res.body.names.S01, STD_NAMES_EXPECTED.S01);
  const call = pool.__calls[0];
  assert.match(call.sqlText, /_TPDProcType/);
  assert.match(call.sqlText, /IN \(@n_S01/);
  assert.equal(call.inputs?.n_S01, STD_NAMES_EXPECTED.S01);
});

test('handleStdMap — 이름 미등록/중복이면 409 STD_MISSING (부분 결과를 stdMap 으로 내주지 않는다)', async () => {
  const partial = STD_ROWS_OK.slice(1); // S01 누락
  const dupd = [...STD_ROWS_OK, { ProcTypeSeq: 9999, ProcTypeName: STD_NAMES_EXPECTED.S06 }]; // S06 중복
  for (const [rows, expect] of [[partial, /S01/], [dupd, /S06/]]) {
    const res = makeRes();
    await handleStdMap(makeReq({ method: 'GET' }), res, { getPool: async () => makePool([{ recordset: rows }]) });
    assert.equal(res.statusCode, 409);
    assert.equal(res.body.code, 'STD_MISSING');
    assert.equal(res.body.stdMap, undefined, '부분 stdMap 을 내주면 안 된다');
    assert.match(JSON.stringify([...res.body.missing, ...res.body.dup]), expect);
  }
});

// ---------------------------------------------------------------------------
// GET /sets — AssetSeq 는 _TDAItem 에서 읽는다(AutoSetD 에 컬럼 없음, 2026-09-05 canary 실사고)
// ---------------------------------------------------------------------------
test('handleSets — 상세 쿼리는 I.AssetSeq 를 읽고 D.AssetSeq 를 참조하지 않는다', async () => {
  const pool = makePool([
    { recordset: [{ Seq: 73, FactUnit: 2, ModelSeq: 20015358 }] },
    { recordset: [] },
  ]);
  const res = makeRes();
  await handleSets(makeReq({ method: 'GET', query: { modelSeq: 20015358 } }), res, { getPool: async () => pool });
  assert.equal(res.statusCode, 200);
  const dSql = pool.__calls[1].sqlText;
  assert.match(dSql, /Evdm_TPDProcItemAutoSetD D/);
  assert.match(dSql, /\bI\.AssetSeq\b/, 'AssetSeq 는 _TDAItem(I) 에서');
  assert.doesNotMatch(dSql, /\bD\.AssetSeq\b/, 'AutoSetD 에는 AssetSeq 컬럼이 없다');
});

// ---------------------------------------------------------------------------
// 스코프 — Sort0 제품 기준품목(품번=붐 기종코드, CPPOP 접두 없음)·그 호기('…-BOOM#0001') 허용 (2026-09-05)
// ---------------------------------------------------------------------------
test('handleWrite — rollbackItems 는 제품 기준품목 "CP56CXN-BOOM"(CPPOP 접두 없음)을 스코프 안으로 본다', async () => {
  const pool = makePool([
    { recordset: [{ ItemSeq: 1049379, ItemNo: 'CP56CXN-BOOM' }] },
  ]);
  const { deps, calls } = baseWriteDeps({ getPool: async () => pool });
  const req = makeReq({ body: { action: 'rollbackItems', payload: { itemSeqs: [1049379] } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.equal(calls.exec.length, 1, '스코프 통과 → items 체인 실행');
});

test('handleWrite — serialsDelete 는 제품 기준품목 호기 "CP56CXN-BOOM#0001" 을 스코프 안으로 본다', async () => {
  const pool = makePool([
    { recordset: [{ ItemSeq: 2002, ItemNo: 'CP56CXN-BOOM#0001' }] },
  ]);
  const { deps, calls } = baseWriteDeps({ getPool: async () => pool });
  const req = makeReq({ body: { action: 'serialsDelete', payload: { itemSeqs: [2002] } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.equal(calls.exec.length, 1);
});

test('handleWrite — 완제품 기종 "CP56CXN" 자체(-BOOM 아님)는 여전히 400 OUT_OF_SCOPE', async () => {
  const pool = makePool([
    { recordset: [{ ItemSeq: 3003, ItemNo: 'CP56CXN' }] },
  ]);
  const { deps, calls } = baseWriteDeps({ getPool: async () => pool });
  const req = makeReq({ body: { action: 'rollbackItems', payload: { itemSeqs: [3003] } } });
  const res = makeRes();
  await handleWrite(req, res, deps);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, 'OUT_OF_SCOPE');
  assert.equal(calls.exec.length, 0);
});
