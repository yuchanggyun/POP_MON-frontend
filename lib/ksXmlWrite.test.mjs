// 쓰기 체인 유틸 단위 테스트 (node:test) — DB 미접속 (순수함수 + 게이트만)
// 실행: cd frontend && node --test lib/ksXmlWrite.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import {
  MRP_WRITE_CHAINS, MRP_WRITE_SP_WHITELIST, isWriteEnabled,
  buildWriteEnvelope, recordsToRows, hasErrorRows, firstErrorMessage,
  execWriteChain,
  BUYREQ_PGM_SEQ, BUYREQ_WRITE_CHAINS, BUYREQ_WRITE_SP_WHITELIST,
  isBuyReqWriteEnabled, execWriteChainCfg,
  POREQ_PGM_SEQ, POREQ_WRITE_CHAINS, POREQ_WRITE_SP_WHITELIST, isPoReqWriteEnabled,
} from './ksXmlWrite.mjs';
import { sql } from './db.mjs';

test('체인 정의 — 5액션, K-WF 2단(체크→본처리) 순서 (agent2/agent4 실측)', () => {
  assert.deepEqual(Object.keys(MRP_WRITE_CHAINS).sort(),
    ['itemDelete', 'itemSave', 'mrpConfirm', 'mrpDelete', 'stkQtySum']);
  assert.deepEqual(MRP_WRITE_CHAINS.mrpDelete.map((s) => s.sp),
    ['EVDM_SPDBomHubMRPInfoCheck', 'EVDM_SPDBomHubMRPInfoUpdate']);
  assert.equal(MRP_WRITE_CHAINS.mrpDelete[1].input, 'previous');
  assert.equal(MRP_WRITE_SP_WHITELIST.size, 8); // 유니크 SP: ItemUpdate/ConCheck/Con/InfoCheck/InfoUpdate/ItemCheck/ItemDelete/StkQtySum
});

test('게이트 — MRP_WRITE_ENABLED 미설정/false면 차단', () => {
  delete process.env.MRP_WRITE_ENABLED;
  assert.equal(isWriteEnabled(), false);
  process.env.MRP_WRITE_ENABLED = 'false';
  assert.equal(isWriteEnabled(), false);
  process.env.MRP_WRITE_ENABLED = 'true';
  assert.equal(isWriteEnabled(), true);
  delete process.env.MRP_WRITE_ENABLED;
});

test('buildWriteEnvelope — CommonHeader 자동 + XML 이스케이프 + null 생략', () => {
  const xml = buildWriteEnvelope([{ WorkingTag: 'U', OrderSeq: 413, Remark: 'A&B<C>', FixQty: null }]);
  assert.ok(xml.startsWith('<ROOT><DataBlock2>'));
  assert.ok(xml.includes('<WorkingTag>U</WorkingTag>'));
  assert.ok(xml.includes('<IDX_NO>1</IDX_NO>'));
  assert.ok(xml.includes('<Status>0</Status>'));
  assert.ok(xml.includes('<Remark>A&amp;B&lt;C&gt;</Remark>'));
  assert.ok(!xml.includes('<FixQty>'), 'null 필드는 요소 생략');
});

test('recordsToRows — Date→YYYYMMDD, null 제거', () => {
  const rows = recordsToRows([{ OrderSeq: 413, CreateDate: new Date(2025, 3, 1), Nil: null }]);
  assert.equal(rows[0].CreateDate, '20250401');
  assert.ok(!('Nil' in rows[0]));
});

test('hasErrorRows / firstErrorMessage — Status≠0 판정 (agent2 표준 recordset)', () => {
  assert.equal(hasErrorRows([{ Status: 0 }, { Status: '0' }]), false);
  const bad = [{ Status: 0, Result: '' }, { Status: 1044, Result: '다음 작업이 진행되어서 변경,삭제할 수 없습니다.' }];
  assert.equal(hasErrorRows(bad), true);
  assert.equal(firstErrorMessage(bad), '다음 작업이 진행되어서 변경,삭제할 수 없습니다.');
});

// ---------------------------------------------------------------------------
// execWriteChain 커버링 테스트 — 리뷰 발견 2건(연결 누수/silent-success) 회귀 방지.
//
// ksXmlWrite.mjs는 `new sql.Transaction(pool)` / `new sql.Request(tx)`를 호출 시점에
// (비구조화 없이) sql 객체 프로퍼티로 참조한다. db.mjs가 재노출하는 `sql`은 mssql 패키지의
// 동일 싱글턴 객체(ESM default-import interop = CJS module.exports 참조 공유)이고, 스캔 결과
// `Transaction`/`Request` 프로퍼티는 writable:true/configurable:true — 실행 중 교체 가능함을
// 확인했다(node -e 프로브). 따라서 실 DB 없이 이 프로퍼티만 페이크로 바꿔 control flow를 검증한다.
// ---------------------------------------------------------------------------
function installFakeSqlDriver() {
  const origTransaction = sql.Transaction;
  const origRequest = sql.Request;
  const state = { queue: [], calls: [], txInstances: [], beginError: null };

  class FakeTransaction {
    constructor(pool) {
      this.pool = pool;
      this.began = false;
      this.committed = false;
      this.rolledBack = false;
      state.txInstances.push(this);
    }
    async begin() {
      if (state.beginError) throw state.beginError;
      this.began = true;
    }
    async commit() {
      this.committed = true;
    }
    async rollback() {
      this.rolledBack = true;
    }
  }

  class FakeRequest {
    constructor(tx) {
      this.tx = tx;
      this.inputs = {};
    }
    input(name, _type, value) {
      this.inputs[name] = value;
    }
    async execute(sp) {
      state.calls.push({
        sp, xmlDocument: this.inputs.xmlDocument, workingTag: this.inputs.WorkingTag,
        serviceSeq: this.inputs.ServiceSeq, pgmSeq: this.inputs.PgmSeq,
      });
      if (state.queue.length === 0) {
        throw new Error(`FakeRequest: ${sp}에 대한 스크립트된 결과 없음`);
      }
      const next = state.queue.shift();
      if (next.error) throw next.error;
      return { recordset: next.recordset };
    }
  }

  sql.Transaction = FakeTransaction;
  sql.Request = FakeRequest;

  // execWriteChain은 각 단계마다 console.log/warn으로 진단 로그를 남긴다(운영 진단용, 이번 수정
  // 대상 아님 — 건드리지 않는다). 테스트 출력을 pristine하게 유지하기 위해 테스트 스코프에서만
  // 조용히 만들고 restore()에서 원복한다.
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

test('execWriteChain — 게이트 off면 request.execute 호출 전에 차단(MRP_WRITE_ENABLED)', async () => {
  delete process.env.MRP_WRITE_ENABLED;
  const driver = installFakeSqlDriver();
  try {
    await assert.rejects(
      () => execWriteChain({}, 'itemSave', [{ OrderSeq: 1 }], 1),
      /MRP_WRITE_ENABLED/,
    );
    assert.equal(driver.state.calls.length, 0, '게이트 차단 시 request.execute가 호출되면 안 됨');
    assert.equal(driver.state.txInstances.length, 0, '게이트 차단 시 Transaction도 생성되면 안 됨');
  } finally {
    driver.restore();
  }
});

test('execWriteChain — mrpConfirm 정상 2단계: commit 1회, 2단계가 1단계 echo 행을 입력으로 사용', async () => {
  process.env.MRP_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [{ Status: 0, OrderSeq: 1 }] },
    { recordset: [{ Status: 0, OrderSeq: 1 }] },
  );
  try {
    const result = await execWriteChain({}, 'mrpConfirm', [{ OrderSeq: 1 }], 1);
    assert.deepEqual(result, { ok: true, rows: [{ Status: 0, OrderSeq: 1 }] });
    assert.equal(driver.state.calls.length, 2, 'Check→MrpCon 2단계 모두 실행');
    assert.equal(driver.state.calls[0].sp, 'EVDM_SPDBomHubMRPItemMrpConCheck');
    assert.equal(driver.state.calls[1].sp, 'EVDM_SPDBomHubMRPItemMrpCon');
    assert.ok(
      driver.state.calls[1].xmlDocument.includes('<OrderSeq>1</OrderSeq>'),
      '2단계 입력 XML이 1단계 echo 행(OrderSeq)을 포함해야 함',
    );
    const tx = driver.state.txInstances[0];
    assert.equal(tx.committed, true);
    assert.equal(tx.rolledBack, false);
  } finally {
    driver.restore();
    delete process.env.MRP_WRITE_ENABLED;
  }
});

test('execWriteChain — 1단계 Status≠0 → rollback, 2단계(MrpCon) 미실행, ok:false', async () => {
  process.env.MRP_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [{ Status: 1044, Result: '다음 작업이 진행되어서 변경,삭제할 수 없습니다.' }] },
  );
  try {
    const result = await execWriteChain({}, 'mrpConfirm', [{ OrderSeq: 1 }], 1);
    assert.deepEqual(result, {
      ok: false,
      rows: [{ Status: 1044, Result: '다음 작업이 진행되어서 변경,삭제할 수 없습니다.' }],
    });
    assert.equal(driver.state.calls.length, 1, 'Check 실패 시 MrpCon은 호출되면 안 됨');
    assert.equal(driver.state.calls[0].sp, 'EVDM_SPDBomHubMRPItemMrpConCheck');
    const tx = driver.state.txInstances[0];
    assert.equal(tx.rolledBack, true);
    assert.equal(tx.committed, false);
  } finally {
    driver.restore();
    delete process.env.MRP_WRITE_ENABLED;
  }
});

test('execWriteChain — finding 2: 비종결 단계(Check) 빈 recordset → silent-success 대신 throw+rollback', async () => {
  process.env.MRP_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queue.push({ recordset: [] });
  try {
    await assert.rejects(
      () => execWriteChain({}, 'mrpConfirm', [{ OrderSeq: 1 }], 1),
      /쓰기 체인 이상.*결과 0행/,
    );
    assert.equal(driver.state.calls.length, 1, 'Check가 빈 결과면 MrpCon은 호출되면 안 됨');
    const tx = driver.state.txInstances[0];
    assert.equal(tx.rolledBack, true, 'throw가 바깥 catch로 전파되어 rollback 되어야 함');
    assert.equal(tx.committed, false);
  } finally {
    driver.restore();
    delete process.env.MRP_WRITE_ENABLED;
  }
});

test('execWriteChain — finding 1: tx.begin() 실패 시 request.execute 없이 원본 에러로 reject + rollback 시도', async () => {
  process.env.MRP_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.beginError = new Error('begin 실패(연결 소진 시뮬레이션)');
  try {
    await assert.rejects(
      () => execWriteChain({}, 'itemSave', [{ OrderSeq: 1 }], 1),
      /begin 실패/,
    );
    assert.equal(driver.state.calls.length, 0, 'begin 실패 시 request.execute가 호출되면 안 됨');
    const tx = driver.state.txInstances[0];
    assert.equal(tx.began, false);
    assert.equal(
      tx.rolledBack, true,
      'begin()이 try 안으로 이동했으므로 begin 실패도 catch에서 rollback 시도(베스트에포트)되어야 함 — ' +
      'begin()이 try 밖에 있던 수정 전 코드라면 이 지점에 도달하지 못하고 rolledBack이 false로 남는다',
    );
  } finally {
    driver.restore();
    delete process.env.MRP_WRITE_ENABLED;
  }
});

// ---------------------------------------------------------------------------
// BUYREQ 쓰기 러너 (화면 2003497 일괄품의) — Task 8. probe §4 확정 체인.
// 이 단계는 러너 파라미터화(_runChain 공통추출) + 체인 메타데이터만 정의한다.
// 필드 화이트리스트/WorkingTag 강제는 Task 9. 라이브 쓰기는 BUYREQ_WRITE_ENABLED 게이트 OFF.
// ---------------------------------------------------------------------------

test('BUYREQ_WRITE_CHAINS 3액션 정의', () => {
  assert.deepEqual(Object.keys(BUYREQ_WRITE_CHAINS).sort(), ['mrpItemSave', 'orderInfoSave', 'procSave']);
});

test('isBuyReqWriteEnabled 게이트', () => {
  delete process.env.BUYREQ_WRITE_ENABLED;
  assert.equal(isBuyReqWriteEnabled(), false);
  process.env.BUYREQ_WRITE_ENABLED = 'true';
  assert.equal(isBuyReqWriteEnabled(), true);
  delete process.env.BUYREQ_WRITE_ENABLED;
});

test('BUYREQ 체인 serviceSeq/SP — probe §4 계약 (procSave 2002876 / mrpItemSave 2003182 / orderInfoSave 2002728)', () => {
  assert.equal(BUYREQ_PGM_SEQ, 2003497);
  // §4.1 구매-생산여부저장: 단일 SP
  assert.equal(BUYREQ_WRITE_CHAINS.procSave.serviceSeq, 2002876);
  assert.deepEqual(BUYREQ_WRITE_CHAINS.procSave.steps.map((s) => s.sp), ['evdm_SPDPBOMProcSave']);
  // §4.2 MRP자재집계실행: 단일 SP + 스칼라 @WorkingTag='M' (SP `IF @WorkingTag='M'` 게이트 통과용, Task 11 실증)
  assert.equal(BUYREQ_WRITE_CHAINS.mrpItemSave.serviceSeq, 2003182);
  assert.deepEqual(BUYREQ_WRITE_CHAINS.mrpItemSave.steps.map((s) => s.sp), ['EVDM_SPDBomHubMRPItemSave']);
  assert.equal(BUYREQ_WRITE_CHAINS.mrpItemSave.scalarWorkingTag, 'M',
    'mrpItemSave만 스칼라 WorkingTag=M — 러너가 SP 스칼라 게이트를 통과시키는 배선');
  // procSave/orderInfoSave는 scalarWorkingTag 없음(→러너 기본 '') — per-row WorkingTag가 A/U/D/'U' 구동
  assert.ok(!BUYREQ_WRITE_CHAINS.procSave.scalarWorkingTag, 'procSave는 scalarWorkingTag 없음(falsy)');
  assert.ok(!BUYREQ_WRITE_CHAINS.orderInfoSave.scalarWorkingTag, 'orderInfoSave는 scalarWorkingTag 없음(falsy)');
  // §4.3 수주정보저장: ProcessServiceSeq(SP소속)=2002728 — KWF 래퍼 2002725 아님. Check→Save 2단
  assert.equal(BUYREQ_WRITE_CHAINS.orderInfoSave.serviceSeq, 2002728);
  assert.deepEqual(BUYREQ_WRITE_CHAINS.orderInfoSave.steps.map((s) => s.sp),
    ['EVDM_SPDSpecOrderInfoCheck', 'EVDM_SPDSpecOrderInfoSave']);
  assert.equal(BUYREQ_WRITE_CHAINS.orderInfoSave.steps[1].input, 'previous');
  // 전 체인 pgmSeq=2003497
  for (const c of Object.values(BUYREQ_WRITE_CHAINS)) assert.equal(c.pgmSeq, 2003497);
  // whitelist = 4 유니크 SP (오타 회귀 방지)
  assert.equal(BUYREQ_WRITE_SP_WHITELIST.size, 4);
  for (const sp of ['evdm_SPDPBOMProcSave', 'EVDM_SPDBomHubMRPItemSave',
    'EVDM_SPDSpecOrderInfoCheck', 'EVDM_SPDSpecOrderInfoSave']) {
    assert.ok(BUYREQ_WRITE_SP_WHITELIST.has(sp), `whitelist에 ${sp} 포함`);
  }
});

test('execWriteChainCfg — 게이트 off면 request.execute 호출 전에 차단(BUYREQ_WRITE_ENABLED)', async () => {
  delete process.env.BUYREQ_WRITE_ENABLED;
  const driver = installFakeSqlDriver();
  try {
    await assert.rejects(
      () => execWriteChainCfg({}, BUYREQ_WRITE_CHAINS, 'procSave', [{ BomOrderSeq: 1 }], 1),
      /BUYREQ_WRITE_ENABLED/,
    );
    assert.equal(driver.state.calls.length, 0, '게이트 차단 시 request.execute가 호출되면 안 됨');
    assert.equal(driver.state.txInstances.length, 0, '게이트 차단 시 Transaction도 생성되면 안 됨');
  } finally {
    driver.restore();
  }
});

test('execWriteChainCfg — 알 수 없는 체인키 throw', async () => {
  process.env.BUYREQ_WRITE_ENABLED = 'true';
  try {
    await assert.rejects(
      () => execWriteChainCfg({}, BUYREQ_WRITE_CHAINS, 'nope', [{}], 1),
      /알 수 없는 쓰기 액션/,
    );
  } finally {
    delete process.env.BUYREQ_WRITE_ENABLED;
  }
});

test('execWriteChainCfg — orderInfoSave 2단계(Check→Save) 공통 _runChain 위임: commit 1회, 2단계 previous 입력', async () => {
  process.env.BUYREQ_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [{ Status: 0, OrderInfoSeq: 7, WorkingTag: 'U' }] },
    { recordset: [{ Status: 0, OrderInfoSeq: 7 }] },
  );
  try {
    const result = await execWriteChainCfg(
      {}, BUYREQ_WRITE_CHAINS, 'orderInfoSave', [{ OrderInfoSeq: 7, WorkingTag: 'U' }], 1,
    );
    assert.equal(result.ok, true);
    assert.equal(driver.state.calls.length, 2, 'Check→Save 2단계 모두 실행');
    assert.equal(driver.state.calls[0].sp, 'EVDM_SPDSpecOrderInfoCheck');
    assert.equal(driver.state.calls[1].sp, 'EVDM_SPDSpecOrderInfoSave');
    assert.ok(
      driver.state.calls[1].xmlDocument.includes('<OrderInfoSeq>7</OrderInfoSeq>'),
      '2단계 입력 XML이 1단계 echo 행(previous)을 포함해야 함',
    );
    const tx = driver.state.txInstances[0];
    assert.equal(tx.committed, true);
    assert.equal(tx.rolledBack, false);
  } finally {
    driver.restore();
    delete process.env.BUYREQ_WRITE_ENABLED;
  }
});

test('execWriteChainCfg — 러너가 스칼라 @WorkingTag를 체인별로 전송: mrpItemSave=M, procSave/orderInfoSave=""', async () => {
  process.env.BUYREQ_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  try {
    // mrpItemSave → 스칼라 'M' (SP `IF @WorkingTag='M'` 게이트 통과용)
    driver.state.queue.push({ recordset: [{ Status: 0, OrderSeq: 500 }] });
    await execWriteChainCfg({}, BUYREQ_WRITE_CHAINS, 'mrpItemSave',
      [{ BizUnit: 1, OrderInfoSeq: 37, WorkingTag: 'M' }], 1);
    assert.equal(driver.state.calls.at(-1).sp, 'EVDM_SPDBomHubMRPItemSave');
    assert.equal(driver.state.calls.at(-1).workingTag, 'M',
      'mrpItemSave 러너는 스칼라 @WorkingTag=M을 전송해야 함');

    // procSave → 스칼라 기본 '' (per-row 'U'가 봉투로 실림)
    driver.state.queue.push({ recordset: [{ Status: 0, BomOrderSeq: 1 }] });
    await execWriteChainCfg({}, BUYREQ_WRITE_CHAINS, 'procSave',
      [{ BomOrderSeq: 1, WorkingTag: 'U' }], 1);
    assert.equal(driver.state.calls.at(-1).sp, 'evdm_SPDPBOMProcSave');
    assert.equal(driver.state.calls.at(-1).workingTag, '',
      'procSave 러너는 스칼라 @WorkingTag=""를 전송해야 함(불변)');

    // orderInfoSave → 스칼라 기본 '' (per-row A/U/D가 봉투로 실림)
    driver.state.queue.push(
      { recordset: [{ Status: 0, OrderInfoSeq: 7 }] },
      { recordset: [{ Status: 0, OrderInfoSeq: 7 }] },
    );
    await execWriteChainCfg({}, BUYREQ_WRITE_CHAINS, 'orderInfoSave',
      [{ OrderInfoSeq: 7, WorkingTag: 'U' }], 1);
    assert.equal(driver.state.calls.at(-1).workingTag, '',
      'orderInfoSave 러너는 스칼라 @WorkingTag=""를 전송해야 함(불변)');
  } finally {
    driver.restore();
    delete process.env.BUYREQ_WRITE_ENABLED;
  }
});

// ---------------------------------------------------------------------------
// POREQ 쓰기 러너 (화면 1125 구매요청입력) — Task 10. probe screen_1125_poreq.md §2 확정 체인.
// 1125 m12 라이브저장 = svc 2222 m2 K-WF 10스텝(§2.1) 단일 tx. 실행 SP 7종(Lua ord1/4/9 제외):
//   _SCOMConfirmDelete → _SPUORDPOReqCheck → _SPUORDPOReqItemCheck → _SPUORDPOReqSave
//   → _SPUORDPOReqItemSave → _SCOMSourceDailySave → _SCOMConfirmCreate.
// 전 스텝 input='original'(K-WF는 동일 봉투를 각 SP에 전달, ord4 Lua가 채번 POReqSeq를 블록간 브리지).
// 스칼라 @WorkingTag 게이트 없음(§5 판정) → scalarWorkingTag 미지정(러너 기본 ''), per-row A/U/D 구동.
// 게이트는 gateFn 주입으로 분리(isPoReqWriteEnabled) — BUYREQ 경로 기본값 불변.
// 라이브 쓰기 0건(fake driver control-flow만). 봉투 구조 편차(헤더 DataBlock1/라인 DataBlock2)는
// 러너 미반영 — Task 11 다중블록 봉투 결정 필요(report §concern).
// ---------------------------------------------------------------------------

test('POREQ_WRITE_CHAINS.create — 7스텝 K-WF 재현, serviceSeq 2222 / pgmSeq 1125, scalarWorkingTag 없음', () => {
  assert.equal(POREQ_PGM_SEQ, 1125);
  assert.deepEqual(Object.keys(POREQ_WRITE_CHAINS), ['create']);
  const { create } = POREQ_WRITE_CHAINS;
  assert.equal(create.serviceSeq, 2222, 'svc 2222 비즈니스_구매요청 (§0/§2.1)');
  assert.equal(create.pgmSeq, 1125);
  assert.equal(create.steps.length, 7, '§2.1 10스텝 중 Lua 3스텝(ord1/4/9) 제외 = SP 7종');
  assert.deepEqual(create.steps.map((s) => s.sp), [
    '_SCOMConfirmDelete', '_SPUORDPOReqCheck', '_SPUORDPOReqItemCheck',
    '_SPUORDPOReqSave', '_SPUORDPOReqItemSave', '_SCOMSourceDailySave', '_SCOMConfirmCreate',
  ], 'ord 2→3→5→6→7→8→10 순서 (Delete확정→체크→저장→진행연결→확정생성)');
  // 전 스텝 input='original' (K-WF 동일 봉투 전달, previous-recordset 핸드오프 아님 — §2.1 ord4 Lua 브리지)
  for (const s of create.steps) assert.equal(s.input, 'original', `${s.sp} input=original`);
  // 스칼라 WorkingTag 게이트 없음(§5) → 체인에 scalarWorkingTag 미지정(falsy)
  assert.ok(!create.scalarWorkingTag, 'create는 scalarWorkingTag 없음(falsy → 러너 기본 "")');
  // whitelist = 7 유니크 SP (오타 회귀 방지)
  assert.equal(POREQ_WRITE_SP_WHITELIST.size, 7);
  for (const sp of create.steps.map((s) => s.sp)) {
    assert.ok(POREQ_WRITE_SP_WHITELIST.has(sp), `whitelist에 ${sp} 포함`);
  }
});

test('isPoReqWriteEnabled 게이트 — POREQ_WRITE_ENABLED 미설정 false / "true" true', () => {
  delete process.env.POREQ_WRITE_ENABLED;
  assert.equal(isPoReqWriteEnabled(), false);
  process.env.POREQ_WRITE_ENABLED = 'false';
  assert.equal(isPoReqWriteEnabled(), false);
  process.env.POREQ_WRITE_ENABLED = 'true';
  assert.equal(isPoReqWriteEnabled(), true);
  delete process.env.POREQ_WRITE_ENABLED;
});

test('execWriteChainCfg(gateFn:isPoReqWriteEnabled) — create 7스텝 순서 실행 + commit, 바인딩 ServiceSeq=2222/PgmSeq=1125, 스칼라 WorkingTag=""', async () => {
  process.env.POREQ_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  // 전 스텝 input='original'이라 비종결 단계 빈 recordset 가드 회피 위해 7 스텝 모두 non-empty echo
  for (let i = 0; i < 7; i += 1) driver.state.queue.push({ recordset: [{ Status: 0, POReqSeq: 11141 }] });
  try {
    const rows = [{ WorkingTag: 'A', ItemSeq: 100, Qty: 5, POReqSeq: 0 }];
    const result = await execWriteChainCfg(
      {}, POREQ_WRITE_CHAINS, 'create', rows, 42, { gateFn: isPoReqWriteEnabled },
    );
    assert.equal(result.ok, true);
    assert.equal(driver.state.calls.length, 7, '7 SP 전부 실행');
    assert.deepEqual(driver.state.calls.map((c) => c.sp), [
      '_SCOMConfirmDelete', '_SPUORDPOReqCheck', '_SPUORDPOReqItemCheck',
      '_SPUORDPOReqSave', '_SPUORDPOReqItemSave', '_SCOMSourceDailySave', '_SCOMConfirmCreate',
    ], '§2.1 실행 순서');
    // 바인딩 값 assert (buyreq 교훈) — 전 스텝 svc 2222 / pgm 1125 / 스칼라 WorkingTag ''
    for (const c of driver.state.calls) {
      assert.equal(c.serviceSeq, 2222, `${c.sp} ServiceSeq=2222 바인딩`);
      assert.equal(c.pgmSeq, 1125, `${c.sp} PgmSeq=1125 바인딩`);
      assert.equal(c.workingTag, '', `${c.sp} 스칼라 @WorkingTag='' 전송(게이트 없음)`);
    }
    const tx = driver.state.txInstances[0];
    assert.equal(tx.committed, true);
    assert.equal(tx.rolledBack, false);
  } finally {
    driver.restore();
    delete process.env.POREQ_WRITE_ENABLED;
  }
});

test('execWriteChainCfg(POREQ) — 4번째 스텝(_SPUORDPOReqSave) Status≠0 → rollback, 후속 미실행, ok:false', async () => {
  process.env.POREQ_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [{ Status: 0 }] }, // _SCOMConfirmDelete
    { recordset: [{ Status: 0 }] }, // _SPUORDPOReqCheck
    { recordset: [{ Status: 0 }] }, // _SPUORDPOReqItemCheck
    { recordset: [{ Status: 8001, Result: '필수값 누락' }] }, // _SPUORDPOReqSave 실패
  );
  try {
    const result = await execWriteChainCfg(
      {}, POREQ_WRITE_CHAINS, 'create', [{ WorkingTag: 'A' }], 42, { gateFn: isPoReqWriteEnabled },
    );
    assert.equal(result.ok, false);
    assert.equal(result.rows[0].Result, '필수값 누락');
    assert.equal(driver.state.calls.length, 4, '실패 스텝까지만 실행(후속 3 SP 미실행)');
    assert.equal(driver.state.calls.at(-1).sp, '_SPUORDPOReqSave');
    const tx = driver.state.txInstances[0];
    assert.equal(tx.rolledBack, true);
    assert.equal(tx.committed, false);
  } finally {
    driver.restore();
    delete process.env.POREQ_WRITE_ENABLED;
  }
});

test('게이트 분리 — BUYREQ_WRITE_ENABLED=true여도 gateFn=isPoReqWriteEnabled면 POREQ 미설정 시 차단(교차오염 방지)', async () => {
  process.env.BUYREQ_WRITE_ENABLED = 'true'; // buyreq는 켜짐
  delete process.env.POREQ_WRITE_ENABLED; // poreq는 꺼짐
  const driver = installFakeSqlDriver();
  try {
    await assert.rejects(
      () => execWriteChainCfg(
        {}, POREQ_WRITE_CHAINS, 'create', [{ WorkingTag: 'A' }], 42,
        { gateFn: isPoReqWriteEnabled, gateLabel: 'POREQ_WRITE_ENABLED' },
      ),
      /POREQ_WRITE_ENABLED/,
      'gateFn 주입 시 poreq 게이트로 차단되고 에러 라벨도 POREQ여야 함',
    );
    assert.equal(driver.state.calls.length, 0, '게이트 차단 시 request.execute 미호출');
    assert.equal(driver.state.txInstances.length, 0, '게이트 차단 시 Transaction 미생성');
  } finally {
    driver.restore();
    delete process.env.BUYREQ_WRITE_ENABLED;
  }
});

test('execWriteChainCfg 기본 게이트 불변 — opts 미전달 시 isBuyReqWriteEnabled 사용(POREQ 켜져도 BUYREQ 꺼지면 차단)', async () => {
  delete process.env.BUYREQ_WRITE_ENABLED; // buyreq 꺼짐(기본 게이트)
  process.env.POREQ_WRITE_ENABLED = 'true'; // poreq 켜져도 opts 미전달이면 무관
  const driver = installFakeSqlDriver();
  try {
    await assert.rejects(
      () => execWriteChainCfg({}, POREQ_WRITE_CHAINS, 'create', [{ WorkingTag: 'A' }], 42),
      /BUYREQ_WRITE_ENABLED/,
      'opts 미전달 → 기본 게이트=isBuyReqWriteEnabled (회귀 가드)',
    );
    assert.equal(driver.state.calls.length, 0);
  } finally {
    driver.restore();
    delete process.env.POREQ_WRITE_ENABLED;
  }
});
