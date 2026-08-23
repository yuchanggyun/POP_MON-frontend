// frontend/lib/bomHubMgmtWrite.test.mjs — 실행: cd frontend && node --test lib/bomHubMgmtWrite.test.mjs
// DB 미접속 — 순수함수/게이트/체인정의/in-flight락은 pool 불필요. 실행기 본체(I7)는 ksXmlWrite.test.mjs의
// fake sql.Transaction/sql.Request 교체 기법(installFakeSqlDriver)을 그대로 차용한다.
import test from 'node:test';
import assert from 'node:assert';
import {
  MGMT_CHAINS, MGMT_WRITE_SP_WHITELIST, isMgmtWriteEnabled,
  tryAcquireMgmtLock, releaseMgmtLock, withMgmtLock,
  execMgmtChain, _checkConflicts, _compareLock,
  ACTION_SPECS, coerceRow,
} from './bomHubMgmtWrite.mjs';
import { sql } from './db.mjs';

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
// 통제 Critical 2 픽스(2026-08-23) — commentSave도 mode:'lastdt'에서 mode:'fields'(DesignComment)로
// 전환됐다. 원본 SP(EVDM_SPDSpecOrderInfoItemCommentSave) 기존행 UPDATE가 LastDateTime을 갱신하지 않는
// 결함(READ-ONLY .206 OBJECT_DEFINITION 실측)이라 lastdt 락이 최초 1회 이후 영구 무력화됐기 때문 —
// DesignComment 값 자체를 대조하면 SP가 타임스탬프를 안 갱신해도 실효적으로 충돌을 잡는다.
test('통제 Critical 2 — commentSave 락 모드는 fields(DesignComment), lastdt 아님 (SP 원본 결함 우회)', () => {
  assert.strictEqual(MGMT_CHAINS.commentSave.lock.mode, 'fields');
  assert.deepStrictEqual(MGMT_CHAINS.commentSave.lock.fields, ['DesignComment']);
  assert.strictEqual(MGMT_CHAINS.commentSave.lock.snapshotField, '_commentLock');
  assert.strictEqual(MGMT_CHAINS.commentSave.lock.allowMissingRow, true);
});
// M2 — 체인 정의는 모듈 로드 후 변형 불가(중첩 배열/객체 포함).
test('M2 — MGMT_CHAINS 중첩 동결(steps/lock/keys/fields/allowedTags 전부 freeze)', () => {
  assert.ok(Object.isFrozen(MGMT_CHAINS));
  assert.ok(Object.isFrozen(MGMT_CHAINS.orderInfoSave));
  assert.ok(Object.isFrozen(MGMT_CHAINS.orderInfoSave.steps));
  assert.ok(Object.isFrozen(MGMT_CHAINS.orderInfoSave.steps[0]));
  assert.ok(Object.isFrozen(MGMT_CHAINS.structureDelete.lock));
  assert.ok(Object.isFrozen(MGMT_CHAINS.structureDelete.lock.keys));
  assert.ok(Object.isFrozen(MGMT_CHAINS.structureDelete.lock.fields));
  assert.ok(Object.isFrozen(MGMT_CHAINS.structureDelete.allowedTags));
  assert.throws(() => { MGMT_CHAINS.orderInfoSave.serviceSeq = 1; }, TypeError);
});
// I1 — 체인 정의에 등재된 SP만 실행 가능한 화이트리스트(ksXmlWrite MRP_WRITE_SP_WHITELIST 동형).
test('I1 — MGMT_WRITE_SP_WHITELIST: 4체인 유니크 SP 7종', () => {
  assert.strictEqual(MGMT_WRITE_SP_WHITELIST.size, 7);
  for (const sp of [
    'EVDM_SPDSpecOrderInfoCheck', 'EVDM_SPDSpecOrderInfoSave',
    'EVDM_SPDSpecOrderInfoItemCheck', 'EVDM_SPDSpecOrderInfoItemSave',
    'EVDM_SPDSpecOrderInfoItemCommentSave',
    'EVDM_SPDSpecStructureDCheck', 'EVDM_SPDSpecStructureSave',
  ]) assert.ok(MGMT_WRITE_SP_WHITELIST.has(sp), sp);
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
// M6 — userSeq 방어(양의 정수 아니면 BAD_USER, DB 도달 전 거부).
test('M6 — userSeq가 양의 정수 아니면 BAD_USER(DB 도달 전)', async () => {
  process.env.BOMHUB_MGMT_WRITE_ENABLED = 'true';
  for (const bad of [0, -1, 1.5, NaN, 'x', undefined, null]) {
    const r = await execMgmtChain(null, 'orderInfoSave', [{ WorkingTag: 'A' }], bad);
    assert.deepStrictEqual({ ok: r.ok, code: r.code }, { ok: false, code: 'BAD_USER' }, `userSeq=${bad}`);
  }
  delete process.env.BOMHUB_MGMT_WRITE_ENABLED;
});
// I4 — rows는 1건 이상이어야 한다(DB 도달 전).
test('I4 — rows 빈 배열 → EMPTY_ROWS(DB 도달 전)', async () => {
  process.env.BOMHUB_MGMT_WRITE_ENABLED = 'true';
  const r1 = await execMgmtChain(null, 'orderInfoSave', [], 603);
  assert.deepStrictEqual({ ok: r1.ok, code: r1.code }, { ok: false, code: 'EMPTY_ROWS' });
  delete process.env.BOMHUB_MGMT_WRITE_ENABLED;
});
// N5 — 501건 초과는 원인이 다른 별개 실패라 EMPTY_ROWS와 분리된 TOO_MANY_ROWS로 반환한다(DB 도달 전).
test('N5 — rows 501건 초과 → TOO_MANY_ROWS(EMPTY_ROWS와 별개 코드, DB 도달 전)', async () => {
  process.env.BOMHUB_MGMT_WRITE_ENABLED = 'true';
  const tooMany = Array.from({ length: 501 }, () => ({ WorkingTag: 'A' }));
  const r2 = await execMgmtChain(null, 'orderInfoSave', tooMany, 603);
  assert.deepStrictEqual({ ok: r2.ok, code: r2.code }, { ok: false, code: 'TOO_MANY_ROWS' });
  delete process.env.BOMHUB_MGMT_WRITE_ENABLED;
});
test('in-flight 락 — 이중 획득 거부·해제 후 재획득', () => {
  assert.strictEqual(tryAcquireMgmtLock(), true);
  assert.strictEqual(tryAcquireMgmtLock(), false);
  releaseMgmtLock();
  assert.strictEqual(tryAcquireMgmtLock(), true);
  releaseMgmtLock();
});
// I5 — T5가 유일하게 써야 하는 진입점. 락 점유 중이면 fn 호출 없이 BUSY, 성공/실패 모두 반드시 해제.
test('I5 — withMgmtLock: 정상 실행 후 해제, 점유 중이면 fn 미호출 BUSY, throw해도 해제', async () => {
  let called = 0;
  const r1 = await withMgmtLock(async () => { called += 1; return { ok: true, rows: [] }; });
  assert.deepStrictEqual(r1, { ok: true, rows: [] });
  assert.strictEqual(called, 1);
  assert.strictEqual(tryAcquireMgmtLock(), true, '정상 완료 후 락이 해제되어 재획득 가능해야 함');
  releaseMgmtLock();

  assert.strictEqual(tryAcquireMgmtLock(), true); // 외부에서 선점
  const r2 = await withMgmtLock(async () => { called += 1; return { ok: true }; });
  assert.deepStrictEqual(r2, { ok: false, code: 'BUSY', error: '다른 저장이 실행 중입니다' });
  assert.strictEqual(called, 1, '점유 중이면 fn이 호출되면 안 됨');
  releaseMgmtLock();

  await assert.rejects(() => withMgmtLock(async () => { throw new Error('boom'); }), /boom/);
  assert.strictEqual(tryAcquireMgmtLock(), true, 'fn이 throw해도 락은 해제되어야 함(finally)');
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
// 경계 — snap 자체가 undefined(스냅샷 미부착)면 충돌로 취급, null vs ''는 정규화 후 일치.
test('_compareLock 경계 — snap undefined=충돌, fields null vs \'\' 정규화 일치', () => {
  assert.strictEqual(_compareLock('fields', undefined, { ControlNo: 'C1' }, ['ControlNo']), false);
  assert.strictEqual(_compareLock('fields', { ControlNo: null }, { ControlNo: '' }, ['ControlNo']), true);
});
test('허용 WorkingTag 위반 거부', async () => {
  process.env.BOMHUB_MGMT_WRITE_ENABLED = 'true';
  const r = await execMgmtChain(null, 'itemSave', [{ WorkingTag: 'D' }], 603); // itemSave는 U만
  assert.deepStrictEqual({ ok: r.ok, code: r.code }, { ok: false, code: 'BAD_TAG' });
  delete process.env.BOMHUB_MGMT_WRITE_ENABLED;
});
// I6 — structureDelete는 BizUnit/SpecSeq가 그리드 행에 없다(조회 파라미터에만 존재). U/D 행에 라우트가
// 주입 안 하면 트랜잭션 진입 전 fail-loud.
test('I6 — U/D 행에 lock.keys 결측 시 MISSING_KEY(트랜잭션 진입 전)', async () => {
  process.env.BOMHUB_MGMT_WRITE_ENABLED = 'true';
  const r = await execMgmtChain(null, 'structureDelete', [{ WorkingTag: 'D', SpecSerl: 5 }], 603); // BizUnit/SpecSeq 결측
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.code, 'MISSING_KEY');
  assert.deepStrictEqual(r.keys, ['BizUnit','SpecSeq','SpecSerl']);
  assert.deepStrictEqual(r.detail, [{ index: 0, missing: ['BizUnit','SpecSeq'] }]);
  delete process.env.BOMHUB_MGMT_WRITE_ENABLED;
});

// ---------------------------------------------------------------------------
// I7 — 실행기 본체(fake sql.Transaction/sql.Request 교체, ksXmlWrite.test.mjs installFakeSqlDriver 동형).
// bomHubMgmtWrite.mjs는 checkConflicts에서 req.query()를, 스텝 실행에서 req.execute(sp)를 쓰므로
// FakeRequest는 두 메서드 모두를 갖고 각자 별도 큐(queryQueue/execQueue)에서 스크립트된 결과를 뽑는다.
// ---------------------------------------------------------------------------
function installFakeSqlDriver() {
  const origTransaction = sql.Transaction;
  const origRequest = sql.Request;
  const state = { execCalls: [], queryCalls: [], txInstances: [], execQueue: [], queryQueue: [] };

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
    constructor(tx) {
      this.tx = tx;
      this.inputs = {};
    }
    input(name, _type, value) {
      this.inputs[name] = value;
      return this;
    }
    async query(sqlText) {
      state.queryCalls.push({ sqlText, inputs: { ...this.inputs } });
      if (state.queryQueue.length === 0) {
        throw new Error(`FakeRequest.query: 스크립트된 결과 없음 (${sqlText})`);
      }
      const next = state.queryQueue.shift();
      if (next.error) throw next.error;
      return { recordset: next.recordset };
    }
    async execute(sp) {
      state.execCalls.push({
        sp,
        xmlDocument: this.inputs.xmlDocument,
        xmlFlags: this.inputs.xmlFlags,
        serviceSeq: this.inputs.ServiceSeq,
        workingTag: this.inputs.WorkingTag,
        companySeq: this.inputs.CompanySeq,
        languageSeq: this.inputs.LanguageSeq,
        userSeq: this.inputs.UserSeq,
        pgmSeq: this.inputs.PgmSeq,
      });
      if (state.execQueue.length === 0) {
        throw new Error(`FakeRequest.execute: ${sp}에 대한 스크립트된 결과 없음`);
      }
      const next = state.execQueue.shift();
      if (next.error) throw next.error;
      return { recordset: next.recordset };
    }
  }

  sql.Transaction = FakeTransaction;
  sql.Request = FakeRequest;
  const origWarn = console.warn;
  console.warn = () => {};

  return {
    state,
    restore() {
      sql.Transaction = origTransaction;
      sql.Request = origRequest;
      console.warn = origWarn;
    },
  };
}

test('I7-a — 정상 커밋(itemSave): 8파라미터·xmlFlags=2·PgmSeq=2003430 바인딩 + _lock/_commentLock 모두 미노출(N2) + commit', async () => {
  process.env.BOMHUB_MGMT_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queryQueue.push({ recordset: [{ LastDateTime: new Date('2026-01-01T00:00:00.000Z') }] });
  driver.state.execQueue.push(
    { recordset: [{ Status: 0, OrderInfoSeq: 1101, SpecSerl: 5 }] },
    { recordset: [{ Status: 0, OrderInfoSeq: 1101, SpecSerl: 5 }] },
  );
  try {
    // N1 — UI가 queryItems 응답 행을 가공 없이 그대로 보낼 수 있어야 하므로, 이 행은 (원래 itemSave와
    // 무관한) _commentLock도 함께 실어 stripLock이 _lock 외에 _commentLock까지 제거하는지 같이 검증한다(N2).
    const rows = [{
      WorkingTag: 'U', OrderInfoSeq: 1101, SpecSerl: 5,
      _lock: { LastDateTime: '2026-01-01T00:00:00.000Z' },
      _commentLock: { LastDateTime: '2020-01-01T00:00:00.000Z' },
    }];
    const r = await execMgmtChain({}, 'itemSave', rows, 603);
    assert.deepStrictEqual(r, { ok: true, rows: [{ Status: 0, OrderInfoSeq: 1101, SpecSerl: 5 }] });
    assert.strictEqual(driver.state.queryCalls.length, 1, '낙관적 락 대조 쿼리 1회(U 행 1건)');
    assert.strictEqual(driver.state.execCalls.length, 2, 'Check→Save 2스텝 모두 실행');
    assert.strictEqual(driver.state.execCalls[0].sp, 'EVDM_SPDSpecOrderInfoItemCheck');
    assert.strictEqual(driver.state.execCalls[1].sp, 'EVDM_SPDSpecOrderInfoItemSave');
    for (const c of driver.state.execCalls) {
      assert.strictEqual(c.xmlFlags, 2);
      assert.strictEqual(c.pgmSeq, 2003430);
      assert.strictEqual(c.serviceSeq, 2002732);
      assert.strictEqual(c.companySeq, 1);
      assert.strictEqual(c.languageSeq, 1);
      assert.strictEqual(c.userSeq, 603);
      assert.strictEqual(c.workingTag, '');
      assert.ok(!c.xmlDocument.includes('_lock'), '_lock은 봉투에서 stripLock으로 제거되어야 함');
      assert.ok(!c.xmlDocument.includes('_commentLock'), 'N2 — _commentLock도 stripLock으로 제거되어야 함');
    }
    const tx = driver.state.txInstances[0];
    assert.strictEqual(tx.committed, true);
    assert.strictEqual(tx.rolledBack, false);
  } finally {
    driver.restore();
    delete process.env.BOMHUB_MGMT_WRITE_ENABLED;
  }
});

test('I7-b — dryRun: 전 스텝 성공해도 commit 대신 rollback, ok:true dryRun:true', async () => {
  process.env.BOMHUB_MGMT_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.execQueue.push(
    { recordset: [{ Status: 0, OrderInfoSeq: 9 }] },
    { recordset: [{ Status: 0, OrderInfoSeq: 9 }] },
  );
  try {
    const r = await execMgmtChain({}, 'orderInfoSave', [{ WorkingTag: 'A', OrderInfoSeq: 9 }], 603, { dryRun: true });
    // I2(additive) — dryRun 응답에 stepRows(스텝별 echo)가 추가로 실린다(체인 2스텝 모두).
    assert.deepStrictEqual(r, {
      ok: true, dryRun: true, rows: [{ Status: 0, OrderInfoSeq: 9 }],
      stepRows: [
        { sp: 'EVDM_SPDSpecOrderInfoCheck', rows: [{ Status: 0, OrderInfoSeq: 9 }] },
        { sp: 'EVDM_SPDSpecOrderInfoSave', rows: [{ Status: 0, OrderInfoSeq: 9 }] },
      ],
    });
    assert.strictEqual(driver.state.queryCalls.length, 0, 'WorkingTag=A는 락 대조 대상 아님');
    const tx = driver.state.txInstances[0];
    assert.strictEqual(tx.rolledBack, true);
    assert.strictEqual(tx.committed, false);
  } finally {
    driver.restore();
    delete process.env.BOMHUB_MGMT_WRITE_ENABLED;
  }
});

test('I7-c — SP_REJECTED: 1스텝 Status≠0 → rollback, 2스텝 미실행', async () => {
  process.env.BOMHUB_MGMT_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queryQueue.push({ recordset: [{ LastDateTime: new Date('2026-01-01T00:00:00.000Z') }] });
  driver.state.execQueue.push(
    { recordset: [{ Status: 1044, Result: '다음 작업이 진행되어서 변경,삭제할 수 없습니다.' }] },
  );
  try {
    const rows = [{ WorkingTag: 'U', OrderInfoSeq: 1101, SpecSerl: 5, _lock: { LastDateTime: '2026-01-01T00:00:00.000Z' } }];
    const r = await execMgmtChain({}, 'itemSave', rows, 603);
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.code, 'SP_REJECTED');
    assert.strictEqual(r.error, '다음 작업이 진행되어서 변경,삭제할 수 없습니다.');
    assert.strictEqual(driver.state.execCalls.length, 1, 'Check 실패 시 Save는 호출되면 안 됨');
    const tx = driver.state.txInstances[0];
    assert.strictEqual(tx.rolledBack, true);
    assert.strictEqual(tx.committed, false);
  } finally {
    driver.restore();
    delete process.env.BOMHUB_MGMT_WRITE_ENABLED;
  }
});

test('I7-d — 비종결 단계 0행 → silent-success 대신 throw+rollback', async () => {
  process.env.BOMHUB_MGMT_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queryQueue.push({ recordset: [{ LastDateTime: new Date('2026-01-01T00:00:00.000Z') }] });
  driver.state.execQueue.push({ recordset: [] }); // 1스텝(Check, 비종결) 0행
  try {
    const rows = [{ WorkingTag: 'U', OrderInfoSeq: 1101, SpecSerl: 5, _lock: { LastDateTime: '2026-01-01T00:00:00.000Z' } }];
    await assert.rejects(
      () => execMgmtChain({}, 'itemSave', rows, 603),
      /0행 — 봉투 미적중 의심/,
    );
    assert.strictEqual(driver.state.execCalls.length, 1);
    const tx = driver.state.txInstances[0];
    assert.strictEqual(tx.rolledBack, true);
  } finally {
    driver.restore();
    delete process.env.BOMHUB_MGMT_WRITE_ENABLED;
  }
});

test('I7-e — CONFLICT: 낙관적 락 스냅샷 stale → rollback, conflicts에 {keys,expected,current}(M4)', async () => {
  process.env.BOMHUB_MGMT_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  // 현재 DB의 LastDateTime이 스냅샷과 다름(다른 사용자가 먼저 수정) → 충돌
  driver.state.queryQueue.push({ recordset: [{ LastDateTime: new Date('2026-01-01T00:00:05.000Z') }] });
  try {
    const rows = [{ WorkingTag: 'U', OrderInfoSeq: 1101, _lock: { LastDateTime: '2026-01-01T00:00:00.000Z' } }];
    const r = await execMgmtChain({}, 'orderInfoSave', rows, 603);
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.code, 'CONFLICT');
    assert.strictEqual(r.conflicts.length, 1);
    assert.deepStrictEqual(r.conflicts[0].keys, { OrderInfoSeq: 1101 });
    assert.deepStrictEqual(r.conflicts[0].expected, { LastDateTime: '2026-01-01T00:00:00.000Z' });
    assert.deepStrictEqual(r.conflicts[0].current, { LastDateTime: new Date('2026-01-01T00:00:05.000Z') });
    assert.strictEqual(driver.state.execCalls.length, 0, '충돌 시 SP는 아예 실행되면 안 됨');
    const tx = driver.state.txInstances[0];
    assert.strictEqual(tx.rolledBack, true);
  } finally {
    driver.restore();
    delete process.env.BOMHUB_MGMT_WRITE_ENABLED;
  }
});

// ---------------------------------------------------------------------------
// I2(컨트롤러 승인, additive, 2026-08-03 리뷰 Needs-fixes) — dryRun 전용 관측 2종:
// stepRows(스텝별 echo) + onBeforeRollback(rollback 직전 훅). 커밋 경로는 무영향(아래 I7-h).
// ---------------------------------------------------------------------------
test('I7-g — dryRun: stepRows(스텝별 echo) 반환 + onBeforeRollback이 rollback 직전(아직 rolledBack=false)에 호출됨', async () => {
  process.env.BOMHUB_MGMT_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.execQueue.push(
    { recordset: [{ Status: 0, OrderInfoSeq: 9, Step: 'check' }] },
    { recordset: [{ Status: 0, OrderInfoSeq: 9, Step: 'save' }] },
  );
  let hookCalled = 0;
  let rolledBackAtHookTime = null;
  let txSeenByHook = null;
  const onBeforeRollback = async (tx) => {
    hookCalled += 1;
    txSeenByHook = tx;
    rolledBackAtHookTime = driver.state.txInstances[0].rolledBack;
  };
  try {
    const r = await execMgmtChain({}, 'orderInfoSave', [{ WorkingTag: 'A', OrderInfoSeq: 9 }], 603, { dryRun: true, onBeforeRollback });
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.dryRun, true);
    assert.strictEqual(hookCalled, 1, 'dryRun 성공 시 onBeforeRollback이 정확히 1회 호출되어야 함');
    assert.strictEqual(rolledBackAtHookTime, false, '훅 호출 시점엔 아직 rollback 전이어야 함(같은 tx 안에서 관측 가능해야 하는 설계 의도)');
    assert.strictEqual(txSeenByHook, driver.state.txInstances[0], '훅에 넘겨지는 tx는 이 실행의 실제 tx 인스턴스여야 함');
    assert.deepStrictEqual(r.stepRows, [
      { sp: 'EVDM_SPDSpecOrderInfoCheck', rows: [{ Status: 0, OrderInfoSeq: 9, Step: 'check' }] },
      { sp: 'EVDM_SPDSpecOrderInfoSave', rows: [{ Status: 0, OrderInfoSeq: 9, Step: 'save' }] },
    ]);
    const tx = driver.state.txInstances[0];
    assert.strictEqual(tx.rolledBack, true, '훅 실행 이후 정상적으로 rollback까지 완료되어야 함');
  } finally {
    driver.restore();
    delete process.env.BOMHUB_MGMT_WRITE_ENABLED;
  }
});

test('I7-h — 커밋 경로(비-dryRun)에는 stepRows가 없고 onBeforeRollback도 호출되지 않음(additive는 dryRun 전용)', async () => {
  process.env.BOMHUB_MGMT_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queryQueue.push({ recordset: [{ LastDateTime: new Date('2026-01-01T00:00:00.000Z') }] });
  driver.state.execQueue.push(
    { recordset: [{ Status: 0, OrderInfoSeq: 1101, SpecSerl: 5 }] },
    { recordset: [{ Status: 0, OrderInfoSeq: 1101, SpecSerl: 5 }] },
  );
  let hookCalled = 0;
  const onBeforeRollback = async () => { hookCalled += 1; };
  try {
    const rows = [{ WorkingTag: 'U', OrderInfoSeq: 1101, SpecSerl: 5, _lock: { LastDateTime: '2026-01-01T00:00:00.000Z' } }];
    // dryRun 미지정(=커밋 경로). onBeforeRollback을 실어도 무시되어야 한다(rollback 자체를 안 하므로).
    const r = await execMgmtChain({}, 'itemSave', rows, 603, { onBeforeRollback });
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.dryRun, undefined);
    assert.strictEqual(Object.hasOwn(r, 'stepRows'), false, '커밋 경로 응답에는 stepRows 필드 자체가 없어야 함');
    assert.strictEqual(hookCalled, 0, '커밋 경로에서는 onBeforeRollback이 호출되면 안 됨');
    const tx = driver.state.txInstances[0];
    assert.strictEqual(tx.committed, true);
    assert.strictEqual(tx.rolledBack, false);
  } finally {
    driver.restore();
    delete process.env.BOMHUB_MGMT_WRITE_ENABLED;
  }
});

test('N1 — 스냅샷 필드(chain.lock.snapshotField) 자체가 undefined인 U행은 CONFLICT(양쪽 null 스푸리어스 매치 차단)', async () => {
  process.env.BOMHUB_MGMT_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  // 현재 DB 행의 LastDateTime도 null인 경우: 스냅샷 객체가 있었다면 "양쪽 null=일치"로 무충돌 처리되지만,
  // 여기서는 row에 _lock 자체가 없다(undefined) — _compareLock을 호출하면 우연히 true가 나올 수 있는
  // 케이스라, _checkConflicts가 _compareLock 호출 전에 snap===undefined를 걸러 충돌로 강제해야 한다.
  driver.state.queryQueue.push({ recordset: [{ LastDateTime: null }] });
  try {
    const rows = [{ WorkingTag: 'U', OrderInfoSeq: 1101 }]; // _lock 없음(undefined)
    const r = await execMgmtChain({}, 'orderInfoSave', rows, 603);
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.code, 'CONFLICT');
    assert.strictEqual(r.conflicts.length, 1);
    assert.deepStrictEqual(r.conflicts[0].keys, { OrderInfoSeq: 1101 });
    assert.strictEqual(r.conflicts[0].expected, null);
    assert.deepStrictEqual(r.conflicts[0].current, { LastDateTime: null });
    assert.strictEqual(driver.state.execCalls.length, 0, '충돌 시 SP는 아예 실행되면 안 됨');
  } finally {
    driver.restore();
    delete process.env.BOMHUB_MGMT_WRITE_ENABLED;
  }
});

// 통제 Critical 2 픽스(2026-08-23) — 이 테스트는 원래 lastdt 기준으로 "_lock이 아니라 _commentLock을
// 읽는다"를 증명했다. mode가 fields(DesignComment)로 바뀐 뒤에도 동일한 필드 선택 계약은 유지되므로
// 대조 기준값만 DesignComment로 바꿔 유지한다. _lock에는 무관한 값을 실어 여전히 무시됨을 확인한다.
test('N1 — commentSave는 lock.snapshotField(_commentLock)를 읽는다(_lock은 참조하지 않음) — UI가 queryItems 응답을 그대로 보낼 수 있다', async () => {
  process.env.BOMHUB_MGMT_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  // _lock은 commentSave에서 대조 대상이 아닌 필드(LastDateTime)만 들고 있다 — 참조되면 안 된다.
  // 실제 대조는 _commentLock.DesignComment(fields 모드) vs 현재 DB의 DesignComment.
  driver.state.queryQueue.push({ recordset: [{ DesignComment: '동일 코멘트' }] });
  driver.state.execQueue.push({ recordset: [{ Status: 0, BizUnit: 2, ItemNo: 'FA510-0014E' }] });
  try {
    const rows = [{
      WorkingTag: 'U', BizUnit: 2, ItemNo: 'FA510-0014E',
      _lock: { LastDateTime: '2099-01-01T00:00:00.000Z' }, // 무시되어야 함(commentSave는 이 필드를 안 봄)
      _commentLock: { LastDateTime: null, DesignComment: '동일 코멘트' }, // LastDateTime이 stale/null이어도 값만 일치하면 통과
    }];
    const r = await execMgmtChain({}, 'commentSave', rows, 603);
    assert.strictEqual(r.ok, true, `_lock이 아니라 _commentLock.DesignComment를 대조해야 CONFLICT 없이 통과: ${JSON.stringify(r)}`);
    assert.strictEqual(driver.state.execCalls.length, 1);
    const envelope = driver.state.execCalls[0].xmlDocument;
    assert.ok(!envelope.includes('_lock'), '_lock은 stripLock으로 제거');
    assert.ok(!envelope.includes('_commentLock'), '_commentLock도 stripLock으로 제거');
  } finally {
    driver.restore();
    delete process.env.BOMHUB_MGMT_WRITE_ENABLED;
  }
});
// 통제 Critical 2 — 값 대조가 실효적인지 직접 증명: 다른 사용자가 먼저 DesignComment를 바꾼 경우
// CONFLICT가 나야 한다. 원본 SP 결함(기존행 UPDATE가 LastDateTime 미갱신) 때문에 옛 lastdt 방식이면
// 이 충돌을 놓쳤을 상황 — fields 모드 전환이 실효를 갖는지 확인하는 회귀 테스트.
test('통제 Critical 2 — commentSave: 타인이 먼저 바꾼 DesignComment → CONFLICT (SP 결함으로 lastdt는 이를 못 잡음)', async () => {
  process.env.BOMHUB_MGMT_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queryQueue.push({ recordset: [{ DesignComment: '누군가 먼저 바꾼 코멘트' }] });
  try {
    const rows = [{
      WorkingTag: 'U', BizUnit: 2, ItemNo: 'FA510-0014E',
      _commentLock: { LastDateTime: '2026-01-01T00:00:00.000Z', DesignComment: '원래 코멘트' },
    }];
    const r = await execMgmtChain({}, 'commentSave', rows, 603);
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.code, 'CONFLICT');
    assert.strictEqual(r.conflicts.length, 1);
    assert.deepStrictEqual(r.conflicts[0].current, { DesignComment: '누군가 먼저 바꾼 코멘트' });
    assert.strictEqual(driver.state.execCalls.length, 0, '충돌 시 SP는 아예 실행되면 안 됨');
  } finally {
    driver.restore();
    delete process.env.BOMHUB_MGMT_WRITE_ENABLED;
  }
});

// T6 배선 실결함 픽스 — commentSave는 UI가 항상 WorkingTag='U'(원본 SP가 I/U upsert). 아직
// EVDM_TPDBomPartInfo 행이 없는 품목의 첫 코멘트는 _commentLock={LastDateTime:null} + 현재 행 부재라,
// 이 픽스 전에는 "행 소멸=충돌" 규칙에 걸려 구조적으로 등록 불가능했다(항상 409).
// 통제 Critical 2 픽스 이후에도 이 판정은 그대로 유지된다 — allowMissingRow 게이트는 여전히 _commentLock
// .LastDateTime(참고 필드, mergeCommentLock이 partInfo 행 존재 여부로 채움)을 본다. DesignComment는
// 값 대조 자체(else 분기)에만 관여하므로 이 첫 코멘트 케이스에서는 아예 참조되지 않는다.
test('T6 픽스 — commentSave 첫 코멘트(행 없음) + _commentLock={LastDateTime:null} → 통과(신규 upsert 허용)', async () => {
  process.env.BOMHUB_MGMT_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queryQueue.push({ recordset: [] }); // EVDM_TPDBomPartInfo에 현재 행 없음(첫 코멘트)
  driver.state.execQueue.push({ recordset: [{ Status: 0, BizUnit: 2, ItemNo: 'FA510-0014E' }] });
  try {
    const rows = [{
      WorkingTag: 'U', BizUnit: 2, ItemNo: 'FA510-0014E',
      _commentLock: { LastDateTime: null, DesignComment: null }, // mergeCommentLock 미매칭 기본값과 동일 shape(Critical 2 이후)
    }];
    const r = await execMgmtChain({}, 'commentSave', rows, 603);
    assert.strictEqual(r.ok, true, `첫 코멘트는 CONFLICT 없이 통과해야 함: ${JSON.stringify(r)}`);
    assert.strictEqual(driver.state.execCalls.length, 1, '통과 후 CommentSave SP가 실행돼야 함');
  } finally {
    driver.restore();
    delete process.env.BOMHUB_MGMT_WRITE_ENABLED;
  }
});
test('T6 픽스 — commentSave 스냅에 실제 타임스탬프가 있는데 행이 없으면 CONFLICT 유지(그 사이 삭제됨)', async () => {
  process.env.BOMHUB_MGMT_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queryQueue.push({ recordset: [] }); // 현재 행 부재
  try {
    const rows = [{
      WorkingTag: 'U', BizUnit: 2, ItemNo: 'FA510-0014E',
      _commentLock: { LastDateTime: '2026-01-01T00:00:00.000Z', DesignComment: '원래 코멘트' }, // 이전엔 행이 존재했었다는 뜻 — allowMissingRow 예외 대상 아님
    }];
    const r = await execMgmtChain({}, 'commentSave', rows, 603);
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.code, 'CONFLICT');
    assert.strictEqual(driver.state.execCalls.length, 0, '충돌 시 SP는 아예 실행되면 안 됨');
  } finally {
    driver.restore();
    delete process.env.BOMHUB_MGMT_WRITE_ENABLED;
  }
});

test('I7-f — I2: previous 홉은 recordsToRows 적용(Date→YYYYMMDD, 원본 Date.toString 아님)', async () => {
  process.env.BOMHUB_MGMT_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  const snapshot = { SpecGroupSerl: 1, ControlNo: 'C1', ManageCode: 'M', SpecDetailName: 'D1' };
  driver.state.queryQueue.push({ recordset: [{ ...snapshot }] }); // 스냅샷과 정확히 일치 → 무충돌
  driver.state.execQueue.push(
    { recordset: [{ Status: 0, BizUnit: 2, SpecSeq: 2002042, SpecSerl: 5, SomeDate: new Date(2025, 3, 1) }] }, // Check(원본)
    { recordset: [{ Status: 0, BizUnit: 2, SpecSeq: 2002042, SpecSerl: 5 }] }, // Save(previous)
  );
  try {
    const rows = [{ WorkingTag: 'D', BizUnit: 2, SpecSeq: 2002042, SpecSerl: 5, _lock: snapshot }];
    const r = await execMgmtChain({}, 'structureDelete', rows, 603);
    assert.strictEqual(r.ok, true);
    assert.strictEqual(driver.state.execCalls.length, 2);
    const save = driver.state.execCalls[1];
    assert.ok(save.xmlDocument.includes('<SomeDate>20250401</SomeDate>'),
      `2스텝 입력이 recordsToRows(Date→YYYYMMDD) 적용돼야 함: ${save.xmlDocument}`);
    assert.ok(!save.xmlDocument.includes('GMT'), 'Date.toString() 원형이 그대로 새면 안 됨');
  } finally {
    driver.restore();
    delete process.env.BOMHUB_MGMT_WRITE_ENABLED;
  }
});

// I3 — checkConflicts를 _checkConflicts로 export(테스트 직접 호출).
test('I3 — _checkConflicts: 직접 호출, 일치 시 빈 배열/불일치 시 {keys,expected,current}', async () => {
  const driver = installFakeSqlDriver();
  driver.state.queryQueue.push({ recordset: [{ LastDateTime: new Date('2026-01-01T00:00:00.000Z') }] });
  try {
    const rows = [{ WorkingTag: 'U', OrderInfoSeq: 1101, _lock: { LastDateTime: '2026-01-01T00:00:00.000Z' } }];
    const conflicts = await _checkConflicts({}, MGMT_CHAINS.orderInfoSave, rows);
    assert.deepStrictEqual(conflicts, []);
  } finally {
    driver.restore();
  }
});

// ---------------------------------------------------------------------------
// T5 — ACTION_SPECS·coerceRow (라우트가 쓰는 요청 본문 검증/좁힘 계층). DB 미접속.
// ---------------------------------------------------------------------------
test('coerceRow — 필드 화이트리스트 밖 제거·타입 좁힘·상한', () => {
  const spec = ACTION_SPECS.orderInfoSave;
  const out = coerceRow(spec, { WorkingTag: 'U', OrderInfoSeq: '7', SerialNo: 'S'.repeat(61), Qty: '3', Hack: 'x', _lock: { LastDateTime: null } });
  assert.strictEqual(out.err, 'SerialNo 60자 초과');
  const ok = coerceRow(spec, { WorkingTag: 'A', SerialNo: 'SN-1', SpecSeq: 12, BizUnit: 3, ModelSeq: 1, Qty: 2 });
  assert.strictEqual(ok.err, null);
  assert.strictEqual(ok.row.Hack, undefined);
  assert.strictEqual(ok.row.OrderInfoSeq, undefined); // A행은 채번키 서버 강제 제거(Save가 MAX+1 채번)
});
test('coerceRow — U/D는 키·_lock 필수', () => {
  const spec = ACTION_SPECS.orderInfoSave;
  assert.match(coerceRow(spec, { WorkingTag: 'U', SerialNo: 'S' }).err, /OrderInfoSeq/);
  assert.match(coerceRow(spec, { WorkingTag: 'U', OrderInfoSeq: 7, SerialNo: 'S' }).err, /_lock/);
});
// N1 대칭 — lockField는 체인별로 다르다(commentSave만 '_commentLock'). coerceRow가 스냅샷을 하드코딩한
// '_lock'이 아니라 spec.lockField로 읽고/요구해야, UI가 queryItems 응답을 그대로 보낼 수 있다(T6 전제).
test('coerceRow — commentSave는 lockField가 _commentLock(_lock 아님)', () => {
  const spec = ACTION_SPECS.commentSave;
  assert.strictEqual(spec.lockField, '_commentLock');
  const missing = coerceRow(spec, { WorkingTag: 'U', BizUnit: 2, ItemNo: 'FA510-0014E', _lock: { LastDateTime: null } });
  assert.match(missing.err, /_commentLock/);
  const ok = coerceRow(spec, { WorkingTag: 'U', BizUnit: 2, ItemNo: 'FA510-0014E', _commentLock: { LastDateTime: null } });
  assert.strictEqual(ok.err, null);
  assert.deepStrictEqual(ok.row._commentLock, { LastDateTime: null });
  assert.strictEqual(ok.row._lock, undefined);
});
test('coerceRow — structureDelete D행은 BizUnit/SpecSeq/SpecSerl 3키 전부 필수', () => {
  const spec = ACTION_SPECS.structureDelete;
  assert.deepStrictEqual(spec.keyFields, ['BizUnit', 'SpecSeq', 'SpecSerl']);
  const missing = coerceRow(spec, { WorkingTag: 'D', SpecSerl: 5, _lock: { ControlNo: 'C1' } });
  assert.match(missing.err, /BizUnit|SpecSeq/);
});
test('coerceRow — A행은 _lock/_commentLock 스냅샷 불요', () => {
  const spec = ACTION_SPECS.itemSave;
  // itemSave.allowedTags(체인 정의)는 U만이지만 coerceRow 자체는 태그 검증을 하지 않는다(BAD_TAG는
  // execMgmtChain이 담당) — 여기서는 A 태그일 때 lockField를 요구하지 않는 동작만 확인한다.
  const ok = coerceRow(spec, { WorkingTag: 'A', OrderInfoSeq: 1, SpecSerl: 1, ItemNo: 'X' });
  assert.strictEqual(ok.err, null);
});
// 실측 반영(.206 Evdm_TPDSpecD sys.columns, 2026-08-03): ManageCode는 실컬럼 int(4바이트) — 봉투상 문자로
// 오인해 STR(100)으로 잡았던 것을 INT로 정정. 문자열 'abc'는 Number()가 NaN이라 거부되어야 한다.
test('coerceRow — structureDelete.ManageCode는 INT(실컬럼 int) — 문자 abc 거부', () => {
  const spec = ACTION_SPECS.structureDelete;
  assert.strictEqual(spec.fields.ManageCode.t, 'int');
  const bad = coerceRow(spec, { WorkingTag: 'D', BizUnit: 2, SpecSeq: 2002042, SpecSerl: 5, ManageCode: 'abc', _lock: {} });
  assert.match(bad.err, /ManageCode 정수 아님/);
  const ok = coerceRow(spec, { WorkingTag: 'D', BizUnit: 2, SpecSeq: 2002042, SpecSerl: 5, ManageCode: 7, _lock: {} });
  assert.strictEqual(ok.err, null);
  assert.strictEqual(ok.row.ManageCode, 7);
});
// 실측: ControlNo는 nvarchar(60) — 봉투 상한 200보다 실컬럼이 하한이므로 STR(60)으로 정정.
test('coerceRow — structureDelete.ControlNo는 실컬럼 상한 60자(봉투 200 아님)', () => {
  const spec = ACTION_SPECS.structureDelete;
  assert.strictEqual(spec.fields.ControlNo.max, 60);
  const bad = coerceRow(spec, { WorkingTag: 'D', BizUnit: 2, SpecSeq: 2002042, SpecSerl: 5, ControlNo: 'C'.repeat(61), _lock: {} });
  assert.strictEqual(bad.err, 'ControlNo 60자 초과');
});
// I-1(최종 whole-branch 리뷰, 2026-08-03) — ItemNo='-'는 EVDM_SPDSpecOrderInfoItemQuery_WEB이
// ISNULL(A.ItemNo,'-')로 만드는 표시 가공값(DB 원값 NULL)이다. 그대로 재저장 시 NULL→'-' 오염 +
// BomPartInfo에 키 '-' 쓰레기 행이 생기므로 itemSave/commentSave 양쪽 다 거부해야 한다.
test('I-1 — itemSave: ItemNo=\'-\' 행은 placeholder 거부(NULL 표시 가공값 재저장 차단)', () => {
  const spec = ACTION_SPECS.itemSave;
  const bad = coerceRow(spec, { WorkingTag: 'U', OrderInfoSeq: 1101, SpecSerl: 5, ItemNo: '-', _lock: { LastDateTime: null } });
  assert.strictEqual(bad.row, null);
  assert.match(bad.err, /ItemNo placeholder\('-'\) 행은 저장 불가/);
  const ok = coerceRow(spec, { WorkingTag: 'U', OrderInfoSeq: 1101, SpecSerl: 5, ItemNo: 'FA510-0014E', _lock: { LastDateTime: null } });
  assert.strictEqual(ok.err, null);
});
test('I-1 — commentSave: ItemNo=\'-\' 행은 placeholder 거부', () => {
  const spec = ACTION_SPECS.commentSave;
  const bad = coerceRow(spec, { WorkingTag: 'U', BizUnit: 2, ItemNo: '-', DesignComment: 'x', _commentLock: { LastDateTime: null } });
  assert.strictEqual(bad.row, null);
  assert.match(bad.err, /ItemNo placeholder\('-'\) 행은 저장 불가/);
  const ok = coerceRow(spec, { WorkingTag: 'U', BizUnit: 2, ItemNo: 'FA510-0014E', DesignComment: 'x', _commentLock: { LastDateTime: null } });
  assert.strictEqual(ok.err, null);
});
// 통제 Critical 1 픽스(2026-08-23) — nchar 컬럼 조회값은 SQL Server가 선언 길이만큼 공백을 우측
// 패딩해 돌려준다. 전체행 병합 저장 패턴(itemSave)이 이 패딩값을 그대로 되돌려 보내면, trim 없이는
// 실내용이 없어도(모두 공백) 상한을 넘겨 저장이 전면 차단된다 — 통제 실측 156,834행 전수 스캔에서
// ReleaseDate 실값 0건인데도 모든 itemSave가 400으로 막혔던 원인.
test('통제 Critical 1 — itemSave: 16자 공백패딩 ReleaseDate(nchar(16) 조회값) → trimEnd 후 통과', () => {
  const spec = ACTION_SPECS.itemSave;
  const paddedBlank = ' '.repeat(16); // Evdm_TPDSpecOrderInfoItem.ReleaseDate nchar(16) 전체 공백 조회값
  const ok = coerceRow(spec, {
    WorkingTag: 'U', OrderInfoSeq: 1101, SpecSerl: 5, ReleaseDate: paddedBlank,
    _lock: { LastDateTime: null },
  });
  assert.strictEqual(ok.err, null, `trimEnd 후 통과해야 함: ${JSON.stringify(ok)}`);
  assert.strictEqual(ok.row.ReleaseDate, '', 'trailing 공백은 제거되어 빈 문자열로 저장되어야 함');
});
// ② trim 후에도 상한(STR(8) — 봉투 EVDMCommon._TCAServiceDataBlockSQL(ServiceSeq=2002732/DataBlock4)
// CrTableSQL의 `ReleaseDate NCHAR(8)` 선언, READ-ONLY .206 실측 2026-08-23. 실컬럼(nchar 16자)보다
// 봉투가 더 좁은 병목이라 min(8,16)=8을 상한으로 쓴다)를 초과하면 여전히 거부되어야 한다.
test('통제 Critical 1 — itemSave: trim 후에도 8자 초과인 ReleaseDate는 거부(봉투 계약 상한, min(8,16)=8)', () => {
  const spec = ACTION_SPECS.itemSave;
  assert.strictEqual(spec.fields.ReleaseDate.max, 8);
  const tooLong = coerceRow(spec, {
    WorkingTag: 'U', OrderInfoSeq: 1101, SpecSerl: 5, ReleaseDate: '2026-08-23', // 10자, trimEnd해도 그대로
    _lock: { LastDateTime: null },
  });
  assert.strictEqual(tooLong.row, null);
  assert.strictEqual(tooLong.err, 'ReleaseDate 8자 초과');
  const ok = coerceRow(spec, {
    WorkingTag: 'U', OrderInfoSeq: 1101, SpecSerl: 5, ReleaseDate: '20260823', // 8자 — 경계값 통과
    _lock: { LastDateTime: null },
  });
  assert.strictEqual(ok.err, null);
  assert.strictEqual(ok.row.ReleaseDate, '20260823');
});
// M-2(최종 whole-branch 리뷰, 2026-08-03) — A행(신규 수주정보) NOT NULL 컬럼 4종(감사 §4) 결측 시 거부.
// .226엔 NOT NULL이 없어 개발DB 검증으로는 이 결손이 안 잡히는 부류 — 요청 단계에서 코드로 선제 차단.
test('M-2 — orderInfoSave A행: BizUnit/SpecSeq/ModelSeq/SerialNo 결측 시 거부, 4종 모두 있으면 통과', () => {
  const spec = ACTION_SPECS.orderInfoSave;
  assert.deepStrictEqual(spec.requiredOnAdd, ['BizUnit', 'SpecSeq', 'ModelSeq', 'SerialNo']);
  const missingModelSeq = coerceRow(spec, { WorkingTag: 'A', BizUnit: 2, SpecSeq: 2002042, SerialNo: 'SN-1' });
  assert.strictEqual(missingModelSeq.row, null);
  assert.match(missingModelSeq.err, /A행 ModelSeq 필수/);
  const ok = coerceRow(spec, { WorkingTag: 'A', BizUnit: 2, SpecSeq: 2002042, ModelSeq: 1, SerialNo: 'SN-1' });
  assert.strictEqual(ok.err, null);
});
// Minor #4 — STR 분기는 object/array가 String()으로 "[object Object]"처럼 통과하면 안 된다.
test('coerceRow — STR 필드에 object/array가 오면 문자열 강제변환 없이 거부', () => {
  const spec = ACTION_SPECS.orderInfoSave;
  const objCase = coerceRow(spec, { WorkingTag: 'A', SerialNo: { hack: 1 } });
  assert.match(objCase.err, /SerialNo 문자열\/숫자 아님/);
  const arrCase = coerceRow(spec, { WorkingTag: 'A', SerialNo: ['a', 'b'] });
  assert.match(arrCase.err, /SerialNo 문자열\/숫자 아님/);
  // M-2 이후: requiredOnAdd(BizUnit/SpecSeq/ModelSeq)를 함께 채워야 STR 분기 자체를 검증할 수 있다.
  const numCase = coerceRow(spec, { WorkingTag: 'A', BizUnit: 2, SpecSeq: 2002042, ModelSeq: 1, SerialNo: 123 });
  assert.strictEqual(numCase.err, null);
  assert.strictEqual(numCase.row.SerialNo, '123'); // 숫자는 정상 허용(String() 강제변환)
});
