// 쓰기 체인 유틸 단위 테스트 (node:test) — DB 미접속 (순수함수 + 게이트만)
// 실행: cd frontend && node --test lib/ksXmlWrite.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import {
  MRP_WRITE_CHAINS, MRP_WRITE_SP_WHITELIST, isWriteEnabled,
  buildWriteEnvelope, buildMultiBlockWriteEnvelope, recordsToRows, hasErrorRows, firstErrorMessage,
  execWriteChain,
  BUYREQ_PGM_SEQ, BUYREQ_WRITE_CHAINS, BUYREQ_WRITE_SP_WHITELIST,
  isBuyReqWriteEnabled, execWriteChainCfg,
  POREQ_PGM_SEQ, POREQ_WRITE_CHAINS, POREQ_WRITE_SP_WHITELIST, isPoReqWriteEnabled,
  execPoReqCreateChain, buildSourceDailyRows, buildConfirmCreateRows,
  applyItemSentinelDefaults, POREQ_ITEM_SENTINEL_DEFAULTS,
  CONFIRM_SERVICE_SEQ, SOURCE_DAILY_SERVICE_SEQ, POREQ_STEP_SERVICE_SEQ,
  INVOICE_PGM_SEQ, INVOICE_STEP_SERVICE_SEQ, INVOICE_WRITE_SP_WHITELIST,
  isInvoiceWriteEnabled, execInvoiceCreateChain,
  buildInvoiceCloseCheckRows, buildInvoiceSourceDailyRows, buildInvoiceConfirmCreateRows,
  buildInvoiceWHEmpCheckRows,
  WR_PGM_SEQ, WR_WRITE_CHAINS, WR_WRITE_SP_WHITELIST, WR_CONTROL_VERIFIED, isWrWriteEnabled, execWrWriteChain,
  buildStepEnvelope, execWrSaveChain,
  SL_INVOICE_DELVCFM_STEPS, SL_INVOICE_DELVCFM_SP_WHITELIST, buildDelvCfmStepRows, execInvoiceDelvCfmChain,
  BILL_PGM_SEQ, BILL_HEADER_CONSTANT_DEFAULTS, BILL_ITEM_CONSTANT_DEFAULTS, applyBillDraftDefaults,
  BILL_SAVE_STEPS, BILL_SAVE_SP_WHITELIST, buildBillSaveStepRows, execBillSaveChain,
  assertSalesItemLineFields,
  BILL_DELETE_STEPS, BILL_DELETE_SP_WHITELIST, buildBillDeleteStepRows, execBillDeleteChain,
} from './ksXmlWrite.mjs';
import { sql } from './db.mjs';
import { isPartsAutoDelvWriteEnabled, isPartsAutoBillWriteEnabled } from './slPartsAutoRun.mjs';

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
      // [R-30] 롤백 실패 주입 지점 — 실제로 롤백이 실패하는 상황을 재현한다.
      if (state.rollbackError) throw state.rollbackError;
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

// ---------------------------------------------------------------------------
// Task 10b — 다중블록 쓰기 봉투 + 구매요청 생성 체인 실행기.
// probe screen_1125_poreq.md §2.1 K-WF svc2222 m2 재현: 헤더=DataBlock1(1행)·라인=DataBlock2(N행).
// ord4 Lua 브리지(POReqCheck echo POReqSeq→전 라인) + ItemCheck echo POReqSerl→라인(SP소스 판정 b:
// _SPUORDPOReqItemSave A-branch가 XML의 POReqSerl 직입 SELECT, 자체 재채번 없음 → 웹이 Serl 브리지).
// ---------------------------------------------------------------------------

test('buildMultiBlockWriteEnvelope — DataBlock1/DataBlock2 둘 다 직렬화, 블록별 CommonHeader/DataSeq, 이스케이프/null 생략', () => {
  const xml = buildMultiBlockWriteEnvelope({
    DataBlock1: [{ POReqSeq: 0, Remark: 'A&B<C>', Nil: null }],
    DataBlock2: [{ ItemSeq: 100, Qty: 5 }, { ItemSeq: 101, Qty: 7 }],
  });
  assert.ok(xml.startsWith('<ROOT>'));
  assert.ok(xml.endsWith('</ROOT>'));
  // DataBlock1 먼저, DataBlock2 뒤 (삽입 순서 보존)
  assert.ok(xml.indexOf('<DataBlock1>') < xml.indexOf('<DataBlock2>'), '블록 순서 = 삽입 순서');
  assert.equal((xml.match(/<DataBlock1>/g) || []).length, 1, '헤더 1행');
  assert.equal((xml.match(/<DataBlock2>/g) || []).length, 2, '라인 2행');
  // CommonHeader가 블록마다 채워짐 + DataSeq는 블록 내 1부터
  assert.ok(xml.includes('<DataBlock1><WorkingTag>A</WorkingTag><IDX_NO>1</IDX_NO><DataSeq>1</DataSeq>'));
  // DataBlock2 첫 행 DataSeq=1, 둘째 DataSeq=2 (블록 독립 채번)
  const db2 = xml.slice(xml.indexOf('<DataBlock2>'));
  assert.ok(db2.includes('<DataSeq>1</DataSeq>'));
  assert.ok(db2.includes('<DataSeq>2</DataSeq>'));
  assert.ok(xml.includes('<Remark>A&amp;B&lt;C&gt;</Remark>'), 'XML 이스케이프');
  assert.ok(!xml.includes('<Nil>'), 'null 필드 요소 생략');
});

// --- blockName additive 옵션 (SCM 출장검사 2000061 = DataBlock1) ---
// ⛔블록명이 SP 계약과 다르면 OPENXML이 0행을 파싱해 쓰기가 일어나지 않은 채 성공처럼 커밋된다
//   (조용한 무동작). 기본값 무회귀 + 지정 시 반영을 양쪽 다 고정한다.
//   근거: docs/scm-web/probes/exam_reg_write_contract.md §6
test('buildWriteEnvelope — blockName 미지정 시 DataBlock2 (기존 도메인 무회귀)', () => {
  const rows = [{ OrderSeq: 1 }, { OrderSeq: 2 }];
  const xml = buildWriteEnvelope(rows);
  assert.ok(xml.includes('<DataBlock2>'), '기본 블록은 DataBlock2여야 한다');
  assert.ok(!xml.includes('<DataBlock1>'));
  // 명시적으로 기본값을 넘긴 것과 byte-동일 (인자 추가가 출력에 영향 없음을 고정)
  assert.strictEqual(xml, buildWriteEnvelope(rows, 'DataBlock2'));
});

test('buildWriteEnvelope — blockName 지정 시 그 블록으로 감싼다 (DataBlock1)', () => {
  const xml = buildWriteEnvelope([{ ExamSeq: 0, ExamSerl: 0, PONo: 'P1' }], 'DataBlock1');
  assert.ok(xml.includes('<DataBlock1>'), 'SCM 출장검사 SP는 DataBlock1을 소비한다');
  assert.ok(!xml.includes('<DataBlock2>'));
  // CommonHeader는 블록명과 무관하게 동일하게 실린다
  assert.ok(xml.includes('<WorkingTag>A</WorkingTag>'));
  assert.ok(xml.includes('<DataSeq>1</DataSeq>'));
  assert.ok(xml.includes('<Status>0</Status>'));
});

test('buildMultiBlockWriteEnvelope — 빈/누락 블록 허용, buildWriteEnvelope와 단일블록 동등(byte)', () => {
  // 단일 DataBlock2만 → 기존 buildWriteEnvelope와 완전 동일해야 함(헬퍼 공유 무회귀 증거)
  const rows = [{ WorkingTag: 'U', OrderSeq: 413, Remark: 'A&B<C>', FixQty: null }];
  assert.equal(
    buildMultiBlockWriteEnvelope({ DataBlock2: rows }),
    buildWriteEnvelope(rows),
    'DataBlock2 단독 다중블록 봉투 = buildWriteEnvelope 출력 byte-동일',
  );
  assert.equal(buildMultiBlockWriteEnvelope({ DataBlock1: [] }), '<ROOT></ROOT>', '빈 블록 → 빈 ROOT');
});

test('execPoReqCreateChain — 게이트 off면 request.execute/Transaction 전에 차단', async () => {
  delete process.env.POREQ_WRITE_ENABLED;
  const driver = installFakeSqlDriver();
  try {
    await assert.rejects(
      () => execPoReqCreateChain({}, { header: { ReqDate: '20260714' }, items: [{ ItemSeq: 1 }] }, 42),
      /POREQ_WRITE_ENABLED/,
    );
    assert.equal(driver.state.calls.length, 0, '게이트 차단 시 execute 미호출');
    assert.equal(driver.state.txInstances.length, 0, '게이트 차단 시 Transaction 미생성');
  } finally {
    driver.restore();
  }
});

test('execPoReqCreateChain — 7 SP 순서 실행 + ord4 POReqSeq 브리지 + Serl 브리지(판정 b) + commit + 채번 반환', async () => {
  process.env.POREQ_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  // 순서: ConfirmDelete(빈) → POReqCheck(헤더 echo POReqSeq=777/POReqNo) → ItemCheck(라인 echo POReqSerl 11/12)
  //       → POReqSave(헤더) → ItemSave(라인) → SourceDailySave(빈) → ConfirmCreate(빈)
  driver.state.queue.push(
    { recordset: [] }, // _SCOMConfirmDelete (부수 SP: 빈 recordset 허용)
    { recordset: [{ Status: 0, DataSeq: 1, WorkingTag: 'A', POReqSeq: 777, POReqNo: '202607140001' }] }, // POReqCheck
    { recordset: [ // ItemCheck echo: 채번된 POReqSerl
      { Status: 0, DataSeq: 1, POReqSeq: 777, POReqSerl: 11 },
      { Status: 0, DataSeq: 2, POReqSeq: 777, POReqSerl: 12 },
    ] },
    { recordset: [{ Status: 0, POReqSeq: 777 }] }, // POReqSave
    { recordset: [{ Status: 0, POReqSeq: 777, POReqSerl: 11 }, { Status: 0, POReqSeq: 777, POReqSerl: 12 }] }, // ItemSave
    { recordset: [] }, // _SCOMSourceDailySave (부수 SP: 빈 허용)
    { recordset: [] }, // _SCOMConfirmCreate (부수 SP: 빈 허용)
  );
  try {
    const result = await execPoReqCreateChain(
      {},
      { header: { ReqDate: '20260714', DeptSeq: 5, EmpSeq: 9, SMInOutType: 1, UMPOReqType: 0, POReqSeq: 0 },
        items: [{ ItemSeq: 100, Qty: 5, POReqSeq: 0 }, { ItemSeq: 101, Qty: 7, POReqSeq: 0 }] },
      42,
    );
    assert.deepEqual(result.ok, true);
    assert.equal(result.poReqSeq, 777, '채번 POReqSeq 반환(UI 표시용)');
    assert.equal(result.poReqNo, '202607140001', '채번 POReqNo 반환');
    // 7 SP 정확 순서
    assert.deepEqual(driver.state.calls.map((c) => c.sp), [
      '_SCOMConfirmDelete', '_SPUORDPOReqCheck', '_SPUORDPOReqItemCheck',
      '_SPUORDPOReqSave', '_SPUORDPOReqItemSave', '_SCOMSourceDailySave', '_SCOMConfirmCreate',
    ]);
    // 다중블록 봉투: 첫 스텝부터 DataBlock1(헤더)+DataBlock2(라인) 둘 다 실림 + ord1 TableName 표식
    assert.ok(driver.state.calls[0].xmlDocument.includes('<DataBlock1>'), '헤더 블록 포함');
    assert.ok(driver.state.calls[0].xmlDocument.includes('<DataBlock2>'), '라인 블록 포함');
    assert.ok(driver.state.calls[0].xmlDocument.includes('<TableName>_TPUORDPOReq</TableName>'), 'ord1 헤더 TableName 표식');
    // ★ ord4 브리지: POReqCheck 이후 스텝(ItemCheck/…)의 라인에 POReqSeq=777 전파
    const itemCheckXml = driver.state.calls[2].xmlDocument;
    assert.ok(itemCheckXml.includes('<POReqSeq>777</POReqSeq>'), 'ItemCheck 입력 라인에 채번 POReqSeq 브리지');
    // ★ Serl 브리지(판정 b): ItemCheck echo의 POReqSerl(11/12)이 ItemSave 입력 라인에 실림
    const itemSaveXml = driver.state.calls[4].xmlDocument;
    assert.ok(itemSaveXml.includes('<POReqSerl>11</POReqSerl>'), 'ItemSave 입력에 Serl 11 브리지');
    assert.ok(itemSaveXml.includes('<POReqSerl>12</POReqSerl>'), 'ItemSave 입력에 Serl 12 브리지');
    assert.ok(itemSaveXml.includes('<POReqSeq>777</POReqSeq>'), 'ItemSave 입력에 POReqSeq도 유지');
    // 바인딩: pgm 1125 / 스칼라 WorkingTag '' 는 전 스텝 불변. ServiceSeq는 스텝별 — 부수 SP는
    // 자기 서비스의 DataBlock1 스키마를 요구한다(K-WF ProcessServiceSeq 실측, §9.2):
    // ord2/ord10 확정=2609, ord8 진행연결=3181, 나머지(ord3·5·6·7)=2222.
    const EXPECT_SVC = {
      _SCOMConfirmDelete: 2609, _SCOMSourceDailySave: 3181, _SCOMConfirmCreate: 2609,
    };
    for (const c of driver.state.calls) {
      assert.equal(c.serviceSeq, EXPECT_SVC[c.sp] ?? 2222, `${c.sp} ServiceSeq 바인딩`);
      assert.equal(c.pgmSeq, 1125);
      assert.equal(c.workingTag, '');
    }
    const tx = driver.state.txInstances[0];
    assert.equal(tx.committed, true);
    assert.equal(tx.rolledBack, false);
  } finally {
    driver.restore();
    delete process.env.POREQ_WRITE_ENABLED;
  }
});

test('execPoReqCreateChain — WorkingTag 서버강제: 호출자가 D를 넣어도 전 행 A로 전송', async () => {
  process.env.POREQ_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [] },
    { recordset: [{ Status: 0, POReqSeq: 900, POReqNo: 'N1' }] },
    { recordset: [{ Status: 0, DataSeq: 1, POReqSeq: 900, POReqSerl: 1 }] },
    { recordset: [{ Status: 0 }] },
    { recordset: [{ Status: 0 }] },
    { recordset: [] },
    { recordset: [] },
  );
  try {
    await execPoReqCreateChain(
      {},
      { header: { WorkingTag: 'D', ReqDate: '20260714' }, items: [{ WorkingTag: 'D', ItemSeq: 1 }] },
      42,
    );
    // 첫 스텝 봉투에 D는 없고 A만
    const xml0 = driver.state.calls[0].xmlDocument;
    assert.ok(xml0.includes('<WorkingTag>A</WorkingTag>'), '전 행 WorkingTag=A 서버강제');
    assert.ok(!xml0.includes('<WorkingTag>D</WorkingTag>'), '호출자 D 무시');
  } finally {
    driver.restore();
    delete process.env.POREQ_WRITE_ENABLED;
  }
});

test('execPoReqCreateChain — 중간 스텝(_SPUORDPOReqSave) Status≠0 → rollback, 후속 미실행, ok:false', async () => {
  process.env.POREQ_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [] }, // ConfirmDelete
    { recordset: [{ Status: 0, POReqSeq: 777, POReqNo: 'N1' }] }, // POReqCheck
    { recordset: [{ Status: 0, DataSeq: 1, POReqSeq: 777, POReqSerl: 1 }] }, // ItemCheck
    { recordset: [{ Status: 8001, Result: '필수값 누락' }] }, // POReqSave 실패
  );
  try {
    const result = await execPoReqCreateChain(
      {},
      { header: { ReqDate: '20260714' }, items: [{ ItemSeq: 1 }] },
      42,
    );
    assert.equal(result.ok, false);
    assert.equal(result.rows[0].Result, '필수값 누락');
    assert.equal(driver.state.calls.length, 4, '실패 스텝까지만(후속 3 SP 미실행)');
    assert.equal(driver.state.calls.at(-1).sp, '_SPUORDPOReqSave');
    const tx = driver.state.txInstances[0];
    assert.equal(tx.rolledBack, true);
    assert.equal(tx.committed, false);
  } finally {
    driver.restore();
    delete process.env.POREQ_WRITE_ENABLED;
  }
});

test('execPoReqCreateChain — 부수 SP(ConfirmDelete) 빈 recordset 허용(_runChain 비종결 가드와 달리 throw 안 함)', async () => {
  process.env.POREQ_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  // ConfirmDelete가 빈 recordset(첫=비종결 스텝)이어도 정상 진행되어야 함
  driver.state.queue.push(
    { recordset: [] }, // ConfirmDelete 빈
    { recordset: [{ Status: 0, POReqSeq: 555, POReqNo: 'N2' }] },
    { recordset: [{ Status: 0, DataSeq: 1, POReqSeq: 555, POReqSerl: 1 }] },
    { recordset: [{ Status: 0 }] },
    { recordset: [{ Status: 0 }] },
    { recordset: [] }, // SourceDailySave 빈
    { recordset: [] }, // ConfirmCreate 빈
  );
  try {
    const result = await execPoReqCreateChain(
      {},
      { header: { ReqDate: '20260714' }, items: [{ ItemSeq: 1 }] },
      42,
    );
    assert.equal(result.ok, true, '부수 SP 빈 recordset은 롤백 사유 아님');
    assert.equal(result.poReqSeq, 555);
    assert.equal(driver.state.calls.length, 7);
  } finally {
    driver.restore();
    delete process.env.POREQ_WRITE_ENABLED;
  }
});

// ---------------------------------------------------------------------------
// Task 10b 리뷰 하드닝 — Serl 브리지 DataSeq 키 매칭 + 불일치 방어(Important, live-write 전 필수).
// 이전 구현은 echo[i] 배열 위치로 라인을 대응시켰다(heap/echo 순서가 입력 순서와 같다는 가정).
// 아래는 그 가정이 깨져도(echo 역순 반환) 각 라인이 자기 DataSeq의 POReqSerl을 받는지(a),
// 불일치 시 throw+rollback으로 후속 SP가 실행되지 않는지(b), 헤더도 재스탬프되는지(c) 검증한다.
// ---------------------------------------------------------------------------

test('execPoReqCreateChain — Serl 브리지 DataSeq 키 매칭: echo가 역순으로 와도 각 라인이 자기 DataSeq의 POReqSerl을 받음 + 헤더 POReqSeq 재스탬프', async () => {
  process.env.POREQ_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [] }, // _SCOMConfirmDelete
    { recordset: [{ Status: 0, DataSeq: 1, POReqSeq: 777, POReqNo: '202607140001' }] }, // POReqCheck
    { recordset: [ // ItemCheck echo — DataSeq 역순 반환(2 먼저, 1 나중): heap 순서 가정 깨는 시나리오
      { Status: 0, DataSeq: 2, POReqSerl: 12 },
      { Status: 0, DataSeq: 1, POReqSerl: 11 },
    ] },
    { recordset: [{ Status: 0, POReqSeq: 777 }] }, // POReqSave
    { recordset: [{ Status: 0 }, { Status: 0 }] }, // ItemSave
    { recordset: [] }, // SourceDailySave
    { recordset: [] }, // ConfirmCreate
  );
  try {
    const result = await execPoReqCreateChain(
      {},
      {
        header: { ReqDate: '20260714', POReqSeq: 0 },
        // DataSeq(=배열 위치+1): ItemSeq100→1, ItemSeq101→2
        items: [{ ItemSeq: 100, Qty: 5 }, { ItemSeq: 101, Qty: 7 }],
      },
      42,
    );
    assert.equal(result.ok, true);
    assert.equal(result.poReqSeq, 777);

    // ★ 헤더 재스탬프(c): POReqSave(call[3]) 봉투의 DataBlock1에 채번 POReqSeq가 실려야 함
    const poReqSaveXml = driver.state.calls[3].xmlDocument;
    const headerBlock = poReqSaveXml.match(/<DataBlock1>.*?<\/DataBlock1>/)?.[0] ?? '';
    assert.ok(headerBlock.includes('<POReqSeq>777</POReqSeq>'), 'POReqSave 헤더(DataBlock1)에 재스탬프된 POReqSeq');

    // ★ Serl 브리지(a): ItemSave(call[4]) 입력에서 DataSeq=1 라인(ItemSeq100)은 POReqSerl=11,
    //   DataSeq=2 라인(ItemSeq101)은 POReqSerl=12 — echo가 역순이어도 DataSeq로 정확히 대응.
    const itemSaveXml = driver.state.calls[4].xmlDocument;
    const lineBlocks = itemSaveXml.match(/<DataBlock2>.*?<\/DataBlock2>/g) ?? [];
    assert.equal(lineBlocks.length, 2);
    const line100 = lineBlocks.find((b) => b.includes('<ItemSeq>100</ItemSeq>'));
    const line101 = lineBlocks.find((b) => b.includes('<ItemSeq>101</ItemSeq>'));
    assert.ok(line100?.includes('<POReqSerl>11</POReqSerl>'), 'ItemSeq100(DataSeq=1) → POReqSerl=11');
    assert.ok(line101?.includes('<POReqSerl>12</POReqSerl>'), 'ItemSeq101(DataSeq=2) → POReqSerl=12');
  } finally {
    driver.restore();
    delete process.env.POREQ_WRITE_ENABLED;
  }
});

test('execPoReqCreateChain — Serl 브리지 방어: echo 행수 부족(불일치) → throw+rollback, ItemSave 이후 미실행', async () => {
  process.env.POREQ_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [] }, // ConfirmDelete
    { recordset: [{ Status: 0, POReqSeq: 777, POReqNo: 'N1' }] }, // POReqCheck
    { recordset: [{ Status: 0, DataSeq: 1, POReqSerl: 11 }] }, // ItemCheck echo 1행뿐 (입력은 2행 → 불일치)
  );
  try {
    await assert.rejects(
      () => execPoReqCreateChain(
        {},
        { header: { ReqDate: '20260714' }, items: [{ ItemSeq: 100 }, { ItemSeq: 101 }] },
        42,
      ),
      /쓰기 체인 이상: ItemCheck echo 매칭 실패\(행수\)/,
    );
    assert.equal(driver.state.calls.length, 3, 'ItemCheck까지만 실행(POReqSave 이하 4 SP 미실행)');
    const tx = driver.state.txInstances[0];
    assert.equal(tx.rolledBack, true);
    assert.equal(tx.committed, false);
  } finally {
    driver.restore();
    delete process.env.POREQ_WRITE_ENABLED;
  }
});

test('execPoReqCreateChain — Serl 브리지 방어: 특정 라인의 DataSeq가 echo에 없음 → throw+rollback', async () => {
  process.env.POREQ_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [] },
    { recordset: [{ Status: 0, POReqSeq: 777, POReqNo: 'N1' }] },
    // 행수는 맞지만(2행) DataSeq가 3/4로 어긋남 — 입력 라인은 DataSeq 1/2를 기대
    { recordset: [{ Status: 0, DataSeq: 3, POReqSerl: 11 }, { Status: 0, DataSeq: 4, POReqSerl: 12 }] },
  );
  try {
    await assert.rejects(
      () => execPoReqCreateChain(
        {},
        { header: { ReqDate: '20260714' }, items: [{ ItemSeq: 100 }, { ItemSeq: 101 }] },
        42,
      ),
      /쓰기 체인 이상: ItemCheck echo 매칭 실패\(DataSeq=1 없음\)/,
    );
    assert.equal(driver.state.calls.length, 3);
    const tx = driver.state.txInstances[0];
    assert.equal(tx.rolledBack, true);
    assert.equal(tx.committed, false);
  } finally {
    driver.restore();
    delete process.env.POREQ_WRITE_ENABLED;
  }
});

test('execPoReqCreateChain — Serl 브리지 방어: 매칭된 echo의 POReqSerl이 양의 정수가 아니면 → throw+rollback', async () => {
  process.env.POREQ_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [] },
    { recordset: [{ Status: 0, POReqSeq: 777, POReqNo: 'N1' }] },
    { recordset: [{ Status: 0, DataSeq: 1, POReqSerl: 0 }] }, // POReqSerl=0 — 양의 정수 아님
  );
  try {
    await assert.rejects(
      () => execPoReqCreateChain(
        {},
        { header: { ReqDate: '20260714' }, items: [{ ItemSeq: 100 }] },
        42,
      ),
      /쓰기 체인 이상: ItemCheck echo 매칭 실패\(DataSeq=1 POReqSerl 값 이상/,
    );
    assert.equal(driver.state.calls.length, 3);
    const tx = driver.state.txInstances[0];
    assert.equal(tx.rolledBack, true);
    assert.equal(tx.committed, false);
  } finally {
    driver.restore();
    delete process.env.POREQ_WRITE_ENABLED;
  }
});

// ---------------------------------------------------------------------------
// Task 16 — 진행연결(_TCOMSourceDaily) 편입. ord8 _SCOMSourceDailySave 전용 봉투.
// 근거: docs/erp-buyreq-web/probes/poreq_sourcedaily_linkage.md §6 (경험적 봉투 확정, C1).
// STEP 0 판정=CASE 2(.226 실측): evdm_SPDPBOMJumpQuery 출력 51열에 SourceType/SourceSeq/SourceSerl
// 부재(0) · BomOrderSeq/BomOrderSerl 존재(=원천 BOM 오더 키) → From 링크는 BomOrderSeq/Serl에서.
// FromTableSeq는 상수 2000006(evdm_TPDSpecBomOrderBuyReq), ToTableSeq=12, ToSeq/ToSerl=채번 POReqSeq/
// POReqSerl(웹 직접호출은 미들티어 146002 주입기 우회 → 웹이 To키 직접 스탬프, §6.3 정정).
// ---------------------------------------------------------------------------

test('buildSourceDailyRows — 스키마 케이싱 StdUnitQty(실체인 shape)를 읽어 FromSTDQty/ToSTDQty에 반영 ([E3])', () => {
  // 실제 체인은 write.ts 좁힘을 거쳐 **`StdUnitQty`**(소문자 Std = .206 스키마 케이싱)로 도착한다.
  // 여기서 `STDUnitQty`만 읽으면 STDQty가 조용히 0으로 떨어진다 — 3181 DataBlock1은 nullable이라
  // 오류가 나지 않는 **silent 클래스**. 두 shape 모두 흡수함을 고정한다.
  const [live] = buildSourceDailyRows([{ BomOrderSeq: 182, BomOrderSerl: 45, Qty: 6, StdUnitQty: 6, POReqSerl: 1 }], 777);
  assert.equal(live.FromSTDQty, 6, '스키마 케이싱 StdUnitQty를 읽어야(0이면 [E3] 회귀)');
  assert.equal(live.ToSTDQty, 6);
  const [jump] = buildSourceDailyRows([{ BomOrderSeq: 182, BomOrderSerl: 45, Qty: 6, STDUnitQty: 6, POReqSerl: 1 }], 777);
  assert.equal(jump.FromSTDQty, 6, '점프출력 shape(대문자) 폴백도 유지');
  const [none] = buildSourceDailyRows([{ BomOrderSeq: 182, BomOrderSerl: 45, Qty: 6, POReqSerl: 1 }], 777);
  assert.equal(none.FromSTDQty, 0, '미공급은 0(기존 §1.4 빈값 정규화 유지)');
});

test('buildSourceDailyRows — N items → N 링크행(§6 C1 필드셋), FromSeq 없는(sourceless) 라인은 스킵', () => {
  const rows = buildSourceDailyRows([
    { BomOrderSeq: 182, BomOrderSerl: 45, Qty: 6, STDUnitQty: 6, POReqSerl: 1, ItemSeq: 100 },
    { BomOrderSeq: 182, BomOrderSerl: 44, Qty: 12, STDUnitQty: 12, POReqSerl: 2, ItemSeq: 101 },
    { BomOrderSeq: 0, Qty: 3, POReqSerl: 3 },   // FromSeq<=0 → 스킵(graceful, 데스크톱 동일)
    { Qty: 9, POReqSerl: 4 },                    // BomOrderSeq 부재 → 스킵
  ], 777);
  assert.equal(rows.length, 2, 'sourceless 2행 스킵 → 링크행 2건');
  const r0 = rows[0];
  assert.equal(r0.WorkingTag, 'A', '행별 A-INSERT 게이트(§1.2)');
  assert.equal(r0.FromTableSeq, 2000006, '상수(evdm_TPDSpecBomOrderBuyReq) — SourceType 부재로 상수 사용');
  assert.equal(r0.FromSeq, 182, 'FromSeq=BomOrderSeq');
  assert.equal(r0.FromSerl, 45, 'FromSerl=BomOrderSerl');
  assert.equal(r0.FromSubSerl, 0);
  assert.equal(r0.ToTableSeq, 12, '=_TPUORDPOReqItem ProgTableSeq');
  assert.equal(r0.ToSeq, 777, 'ToSeq=채번 POReqSeq(웹 직접 스탬프, §6.3)');
  assert.equal(r0.ToSerl, 1, 'ToSerl=라인 POReqSerl');
  assert.equal(r0.ToSubSerl, 0);
  assert.equal(r0.FromQty, 6);
  assert.equal(r0.FromSTDQty, 6);
  assert.equal(r0.FromAmt, 0, '§1.4 빈값→0 안전(파리티 한계 — 정확 금액은 경로 b)');
  assert.equal(r0.FromVAT, 0);
  assert.equal(r0.ToQty, 6, 'POReqQty=SUM(ToQty)의 원천 → 정확값');
  assert.equal(r0.ToSTDQty, 6);
  assert.equal(r0.PrevFromTableSeq, 0, 'BOM→구매요청 1단계');
  // 2번째 라인
  assert.equal(rows[1].FromSeq, 182);
  assert.equal(rows[1].FromSerl, 44);
  assert.equal(rows[1].ToSerl, 2);
  assert.equal(rows[1].ToQty, 12);
});

test('execPoReqCreateChain — ord8 _SCOMSourceDailySave 전용 봉투: @ServiceSeq=3181 + DataBlock1 링크행(FromTableSeq 2000006/ToSeq/ToSerl), 타 스텝 2222 불변', async () => {
  process.env.POREQ_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [] }, // _SCOMConfirmDelete
    { recordset: [{ Status: 0, DataSeq: 1, POReqSeq: 777, POReqNo: '202607150001' }] }, // POReqCheck
    { recordset: [ // ItemCheck echo POReqSerl per DataSeq
      { Status: 0, DataSeq: 1, POReqSerl: 11 },
      { Status: 0, DataSeq: 2, POReqSerl: 12 },
    ] },
    { recordset: [{ Status: 0, POReqSeq: 777 }] }, // POReqSave
    { recordset: [{ Status: 0 }, { Status: 0 }] }, // ItemSave
    { recordset: [] }, // _SCOMSourceDailySave (부수 SP — 빈 recordset 허용)
    { recordset: [] }, // _SCOMConfirmCreate
  );
  try {
    const result = await execPoReqCreateChain(
      {},
      {
        header: { ReqDate: '20260715', DeptSeq: 5, EmpSeq: 9, SMInOutType: 1, UMPOReqType: 0 },
        items: [
          { ItemSeq: 100, Qty: 6, STDUnitQty: 6, BomOrderSeq: 182, BomOrderSerl: 45 },
          { ItemSeq: 101, Qty: 12, STDUnitQty: 12, BomOrderSeq: 182, BomOrderSerl: 44 },
        ],
      },
      42,
    );
    assert.equal(result.ok, true);
    assert.equal(result.poReqSeq, 777);

    // ord8 = calls[5] (_SCOMSourceDailySave)
    const src = driver.state.calls[5];
    assert.equal(src.sp, '_SCOMSourceDailySave');
    assert.equal(src.serviceSeq, 3181, 'ord8만 @ServiceSeq=3181 (§6.1 DataBlock1 스키마 소유 서비스)');
    assert.equal(src.pgmSeq, 1125);
    // 전용 봉투: DataBlock1 링크행만(라인 1:1), DataBlock2 없음(ItemSave 라인블록 격리)
    assert.ok(src.xmlDocument.includes('<DataBlock1>'), 'DataBlock1 링크 블록 포함');
    assert.ok(!src.xmlDocument.includes('<DataBlock2>'), 'ord8 봉투엔 DataBlock2 없음(링크 전용)');
    assert.equal((src.xmlDocument.match(/<DataBlock1>/g) || []).length, 2, '라인 1:1 링크행 2건');
    assert.ok(src.xmlDocument.includes('<FromTableSeq>2000006</FromTableSeq>'), '상수 원천테이블');
    assert.ok(src.xmlDocument.includes('<ToTableSeq>12</ToTableSeq>'));
    assert.ok(src.xmlDocument.includes('<ToSeq>777</ToSeq>'), '채번 POReqSeq 스탬프');
    assert.ok(src.xmlDocument.includes('<ToSerl>11</ToSerl>'), '라인 POReqSerl 스탬프');
    assert.ok(src.xmlDocument.includes('<ToSerl>12</ToSerl>'));
    assert.ok(src.xmlDocument.includes('<FromSeq>182</FromSeq>'), 'FromSeq=BomOrderSeq');
    assert.ok(src.xmlDocument.includes('<FromSerl>45</FromSerl>'));
    assert.ok(src.xmlDocument.includes('<FromSerl>44</FromSerl>'));

    // 데이터레이어 4종(ord3·5·6·7)은 svc 2222 유지 + 링크(From*) 필드가 새지 않음(ItemSave DataBlock2 격리).
    // (확정 브라켓 ord2/ord10은 2609 — Task 18 §9.2 K-WF ProcessServiceSeq 실측. 별도 테스트에서 단언.)
    for (const c of driver.state.calls) {
      if (c.sp === '_SCOMSourceDailySave' || c.sp === '_SCOMConfirmDelete' || c.sp === '_SCOMConfirmCreate') continue;
      assert.equal(c.serviceSeq, 2222, `${c.sp}는 2222 유지`);
    }
    const itemSaveXml = driver.state.calls[4].xmlDocument; // ItemSave
    assert.ok(!itemSaveXml.includes('<FromTableSeq>'), 'ItemSave DataBlock2에 From* 링크필드 미유입');

    const tx = driver.state.txInstances[0];
    assert.equal(tx.committed, true);
    assert.equal(tx.rolledBack, false);
  } finally {
    driver.restore();
    delete process.env.POREQ_WRITE_ENABLED;
  }
});

test('execPoReqCreateChain — 전 라인 sourceless(BomOrderSeq 부재)면 ord8 봉투 DataBlock1 비어도 정상 커밋(무링크 no-op)', async () => {
  process.env.POREQ_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [] },
    { recordset: [{ Status: 0, DataSeq: 1, POReqSeq: 555, POReqNo: 'N9' }] },
    { recordset: [{ Status: 0, DataSeq: 1, POReqSerl: 1 }] },
    { recordset: [{ Status: 0 }] },
    { recordset: [{ Status: 0 }] },
    { recordset: [] }, // SourceDailySave — 빈 DataBlock1 → SP 마스터게이트 no-op(빈 recordset)
    { recordset: [] },
  );
  try {
    const result = await execPoReqCreateChain(
      {},
      { header: { ReqDate: '20260715' }, items: [{ ItemSeq: 1, Qty: 3 }] }, // BomOrderSeq 없음
      42,
    );
    assert.equal(result.ok, true, 'sourceless → 링크 무기록이지만 생성은 정상 커밋(graceful)');
    assert.equal(result.poReqSeq, 555);
    const src = driver.state.calls[5];
    assert.equal(src.serviceSeq, 3181);
    assert.equal((src.xmlDocument.match(/<DataBlock1>/g) || []).length, 0, '링크행 0(전 라인 sourceless)');
    assert.ok(!src.xmlDocument.includes('<FromTableSeq>'), '링크행 없음');
  } finally {
    driver.restore();
    delete process.env.POREQ_WRITE_ENABLED;
  }
});

// ===========================================================================
// Task 18 — 확정 브라켓(ord2/ord10) @ServiceSeq 특수화.
// 결함: 평면 @ServiceSeq=2222 바인딩 시 확정 SP가 POReq 헤더 스키마로 DataBlock1을 해석 →
//       #temp에 Cfm* 컬럼 부재 → `Invalid column name 'CfmSeq'`로 1스텝부터 폭발(체인 미완주).
// 근거: K-WF `_TCAServiceMethodKWF`(svc 2222 m2) ord2/ord10 ProcessServiceSeq=2609 실측(§9.2).
// ===========================================================================

test('POREQ_STEP_SERVICE_SEQ — 부수 SP만 등재(ord2/ord10=2609, ord8=3181), 데이터레이어 4종은 미등재(=2222 유지)', () => {
  assert.equal(CONFIRM_SERVICE_SEQ, 2609);
  assert.equal(SOURCE_DAILY_SERVICE_SEQ, 3181);
  assert.deepEqual(POREQ_STEP_SERVICE_SEQ, {
    _SCOMConfirmDelete: 2609, _SCOMSourceDailySave: 3181, _SCOMConfirmCreate: 2609,
  });
  // 데이터레이어 4종은 오버라이드 대상이 아니어야 한다(2222 스키마로 검증 완료된 경로 — 무회귀 가드)
  for (const sp of ['_SPUORDPOReqCheck', '_SPUORDPOReqItemCheck', '_SPUORDPOReqSave', '_SPUORDPOReqItemSave']) {
    assert.equal(POREQ_STEP_SERVICE_SEQ[sp], undefined, `${sp}는 스텝 오버라이드 없음(2222)`);
  }
});

test('buildConfirmCreateRows — CfmSeq=채번 POReqSeq 확정행 1건(§9.3 실측 봉투)', () => {
  assert.deepEqual(buildConfirmCreateRows(11143), [{
    WorkingTag: 'A', TableName: '_TPUORDPOReq', CfmSeq: 11143, CfmSerl: 0, CfmSubSerl: 0,
  }]);
});

test('buildConfirmCreateRows — poReqSeq 이상값(0/음수/null/NaN)은 빈 배열 → ord10 무동작(CfmSeq=0 고아 확정행 생성 차단)', () => {
  for (const bad of [0, -1, null, undefined, NaN, 'abc', 1.5]) {
    assert.deepEqual(buildConfirmCreateRows(bad), [], `poReqSeq=${String(bad)}는 빈 배열`);
  }
});

test('execPoReqCreateChain — ord2/ord10 확정 브라켓: @ServiceSeq=2609 + ord10 DataBlock1=CfmSeq(채번) 전용행', async () => {
  process.env.POREQ_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [{ Status: 0, DataSeq: 1, TableName: '_TPUORDPOReq', CfmSeq: 0 }] }, // ConfirmDelete echo
    { recordset: [{ Status: 0, DataSeq: 1, POReqSeq: 777, POReqNo: '202607150001' }] },
    { recordset: [{ Status: 0, DataSeq: 1, POReqSeq: 777, POReqSerl: 1 }] },
    { recordset: [{ Status: 0, POReqSeq: 777 }] },
    { recordset: [{ Status: 0, POReqSeq: 777, POReqSerl: 1 }] },
    { recordset: [{ Status: 0 }] }, // SourceDailySave
    { recordset: [{ Status: 0, CfmSeq: 777 }] }, // ConfirmCreate echo
  );
  try {
    const result = await execPoReqCreateChain(
      {},
      { header: { ReqDate: '20260715', DeptSeq: 76, EmpSeq: 1547 },
        items: [{ ItemSeq: 13313, Qty: 6, BomOrderSeq: 182, BomOrderSerl: 45 }] },
      603,
    );
    assert.equal(result.ok, true);
    const byName = Object.fromEntries(driver.state.calls.map((c) => [c.sp, c]));

    // ★ ord2: @ServiceSeq=2609 + 공유 봉투 그대로(K-WF ord2 ParametersType=146001 = 원본 inputData)
    const del = byName._SCOMConfirmDelete;
    assert.equal(del.serviceSeq, 2609, 'ord2 ConfirmDelete는 2609(확정 스키마) — 2222면 CfmSeq 오조회');
    assert.ok(del.xmlDocument.includes('<DataBlock1>'), 'ord2 공유 봉투 헤더 블록');
    assert.ok(del.xmlDocument.includes('<DataBlock2>'), 'ord2 공유 봉투 라인 블록(2609 스키마가 무시)');
    assert.ok(del.xmlDocument.includes('<TableName>_TPUORDPOReq</TableName>'), 'ord2 TableName 표식');

    // ★ ord10: @ServiceSeq=2609 + 전용 확정행(CfmSeq=채번 777), 공유 헤더봉투 아님
    const crt = byName._SCOMConfirmCreate;
    assert.equal(crt.serviceSeq, 2609, 'ord10 ConfirmCreate는 2609');
    assert.ok(crt.xmlDocument.includes('<CfmSeq>777</CfmSeq>'), 'ord10 CfmSeq=채번 POReqSeq');
    assert.ok(crt.xmlDocument.includes('<CfmSerl>0</CfmSerl>'), 'ord10 CfmSerl=0');
    assert.ok(crt.xmlDocument.includes('<CfmSubSerl>0</CfmSubSerl>'), 'ord10 CfmSubSerl=0');
    assert.ok(!crt.xmlDocument.includes('<DataBlock2>'), 'ord10은 라인 블록 미포함(확정행 전용 봉투)');
    assert.ok(!crt.xmlDocument.includes('<ReqDate>'), 'ord10에 헤더 필드 미유입(공유봉투 아님 — CfmSeq=0 고아 차단)');

    // ★ ord8 무회귀: 3181 + 링크행 유지
    const sd = byName._SCOMSourceDailySave;
    assert.equal(sd.serviceSeq, 3181, 'ord8은 3181 불변');
    assert.ok(sd.xmlDocument.includes('<FromTableSeq>2000006</FromTableSeq>'), 'ord8 링크행 유지');
    assert.ok(sd.xmlDocument.includes('<ToSeq>777</ToSeq>'), 'ord8 To키 스탬프 유지');

    // ★ 데이터레이어 4종 무회귀: 2222 + 공유 봉투
    for (const sp of ['_SPUORDPOReqCheck', '_SPUORDPOReqItemCheck', '_SPUORDPOReqSave', '_SPUORDPOReqItemSave']) {
      assert.equal(byName[sp].serviceSeq, 2222, `${sp}는 2222 유지(무회귀)`);
      assert.ok(byName[sp].xmlDocument.includes('<DataBlock2>'), `${sp} 공유 봉투 유지`);
    }
    assert.equal(driver.state.txInstances[0].committed, true);
  } finally {
    driver.restore();
    delete process.env.POREQ_WRITE_ENABLED;
  }
});

test('execPoReqCreateChain — 채번 POReqSeq가 있어야 ord10 확정행이 실린다(회귀: 헤더봉투 오전송 시 CfmSeq 부재)', async () => {
  process.env.POREQ_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [{ Status: 0 }] },
    { recordset: [{ Status: 0, DataSeq: 1, POReqSeq: 555, POReqNo: 'N9' }] },
    { recordset: [{ Status: 0, DataSeq: 1, POReqSeq: 555, POReqSerl: 3 }] },
    { recordset: [{ Status: 0 }] },
    { recordset: [{ Status: 0 }] },
    { recordset: [{ Status: 0 }] },
    { recordset: [{ Status: 0 }] },
  );
  try {
    await execPoReqCreateChain({}, { header: { ReqDate: '20260715' }, items: [{ ItemSeq: 1, Qty: 1 }] }, 603);
    const crt = driver.state.calls.find((c) => c.sp === '_SCOMConfirmCreate');
    assert.ok(crt.xmlDocument.includes('<CfmSeq>555</CfmSeq>'), '확정행 CfmSeq = ord4 채번값 추종');
  } finally {
    driver.restore();
    delete process.env.POREQ_WRITE_ENABLED;
  }
});

// ─── [E2] 라인 NOT NULL 센티널 서버기본값 (Task 20 — .206 실측 §11.1) ────────────────
// .206 `_TPUORDPOReqItem` NOT NULL 17열 중 미바인딩 4열(MakerSeq/DelvDate/SMInOutType/WBSSeq).
// 그중 센티널(0) 2열만 서버가 채우고, 업무값 2열은 API 경계에서 필수(400)로 막는다.

test('applyItemSentinelDefaults — 미공급(undefined/null/\'\') NOT NULL 센티널을 0으로 채움', () => {
  assert.deepEqual(POREQ_ITEM_SENTINEL_DEFAULTS, { MakerSeq: 0, WBSSeq: 0 });
  // 키 자체가 없는 경우(toWriteItem이 드롭한 shape)
  assert.deepEqual(applyItemSentinelDefaults({ ItemSeq: 5 }), { ItemSeq: 5, MakerSeq: 0, WBSSeq: 0 });
  // null / '' (write.ts coerce가 optional 빈값을 ''로 남긴 shape)
  assert.deepEqual(applyItemSentinelDefaults({ MakerSeq: null, WBSSeq: '' }), { MakerSeq: 0, WBSSeq: 0 });
});

test('applyItemSentinelDefaults — 공급된 값은 덮어쓰지 않음(0도 보존, 원본 불변)', () => {
  const src = { MakerSeq: 49753, WBSSeq: 12 };
  assert.deepEqual(applyItemSentinelDefaults(src), { MakerSeq: 49753, WBSSeq: 12 });
  assert.deepEqual(src, { MakerSeq: 49753, WBSSeq: 12 }, '원본 불변(새 객체 반환)');
  assert.equal(applyItemSentinelDefaults({ MakerSeq: 0 }).MakerSeq, 0, '명시 0 보존');
});

test('execPoReqCreateChain — [E2] ord7 DataBlock2에 센티널(MakerSeq/WBSSeq=0) 요소가 실린다', async () => {
  process.env.POREQ_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [] }, // ord2 ConfirmDelete
    { recordset: [{ Status: 0, POReqSeq: 777, POReqNo: 'N1' }] }, // ord3 POReqCheck
    { recordset: [{ Status: 0, DataSeq: 1, POReqSeq: 777, POReqSerl: 11 }] }, // ord5 ItemCheck
    { recordset: [{ Status: 0 }] }, // ord6 POReqSave
    { recordset: [{ Status: 0 }] }, // ord7 ItemSave
    { recordset: [] }, // ord8
    { recordset: [] }, // ord10
  );
  try {
    // 점프행 실 shape: MakerSeq/WBSSeq는 toWriteItem이 드롭해 부재. DelvDate/SMInOutType은 업무값(공급).
    await execPoReqCreateChain(
      {},
      {
        header: { ReqDate: '20260715', SMInOutType: 0 },
        items: [{ ItemSeq: 408512, UnitSeq: 1, Qty: 8, DelvDate: '20260720', SMInOutType: 8008001 }],
      },
      1449,
    );
    const itemSaveXml = driver.state.calls.find((c) => c.sp === '_SPUORDPOReqItemSave').xmlDocument;
    assert.ok(itemSaveXml.includes('<MakerSeq>0</MakerSeq>'), 'MakerSeq 센티널 0 요소 존재(NULL 아님)');
    assert.ok(itemSaveXml.includes('<WBSSeq>0</WBSSeq>'), 'WBSSeq 센티널 0 요소 존재(NULL 아님)');
    // 업무값은 호출자 공급분 그대로 — 센티널 발명 없음
    assert.ok(itemSaveXml.includes('<DelvDate>20260720</DelvDate>'), 'DelvDate 업무값 그대로');
    assert.ok(itemSaveXml.includes('<SMInOutType>8008001</SMInOutType>'), 'SMInOutType 라인 업무값 그대로');
    // ⚠ 헤더 SMInOutType(0)이 라인으로 새지 않는다 — 상속 금지(§11.1). 라인 블록만 떼어 검사한다
    //   (전체 XML엔 헤더 DataBlock1의 <SMInOutType>0</SMInOutType>이 정상적으로 들어있으므로).
    const block2 = itemSaveXml.slice(itemSaveXml.indexOf('<DataBlock2>'));
    assert.ok(!block2.includes('<SMInOutType>0</SMInOutType>'), '헤더 0이 라인에 상속되지 않음');
    assert.ok(itemSaveXml.slice(0, itemSaveXml.indexOf('<DataBlock2>')).includes('<SMInOutType>0</SMInOutType>'),
      '헤더 블록엔 헤더값 0 그대로(도메인 분리 확인)');
  } finally {
    driver.restore();
    delete process.env.POREQ_WRITE_ENABLED;
  }
});

test('execPoReqCreateChain — [E2] 공급된 MakerSeq/WBSSeq는 센티널로 덮이지 않고 봉투에 실린다', async () => {
  process.env.POREQ_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [] },
    { recordset: [{ Status: 0, POReqSeq: 778, POReqNo: 'N2' }] },
    { recordset: [{ Status: 0, DataSeq: 1, POReqSeq: 778, POReqSerl: 1 }] },
    { recordset: [{ Status: 0 }] },
    { recordset: [{ Status: 0 }] },
    { recordset: [] },
    { recordset: [] },
  );
  try {
    await execPoReqCreateChain(
      {},
      { header: { ReqDate: '20260715' }, items: [{ ItemSeq: 1, MakerSeq: 49753, WBSSeq: 12, DelvDate: '20260720', SMInOutType: 8007001 }] },
      1449,
    );
    const xml = driver.state.calls.find((c) => c.sp === '_SPUORDPOReqItemSave').xmlDocument;
    assert.ok(xml.includes('<MakerSeq>49753</MakerSeq>'), '공급 MakerSeq 보존');
    assert.ok(xml.includes('<WBSSeq>12</WBSSeq>'), '공급 WBSSeq 보존');
    assert.ok(!xml.includes('<MakerSeq>0</MakerSeq>'), '센티널로 덮이지 않음');
  } finally {
    driver.restore();
    delete process.env.POREQ_WRITE_ENABLED;
  }
});

// ===========================================================================
// Task 7 — 거래명세서(2002821) 저장 체인 `execInvoiceCreateChain`.
// 계약 권위: docs/erp-buyreq-web/probes/invoice_206_contract.md §11 (`.206` 실측 2026-07-16).
// 실 K-WF(svc 2327 m2) OrderSeq 2~18 = 17스텝 중 Lua 4스텝(3/6/16/18) 제외 → 실행 SP 13종.
// ⚠ 스텝 식별은 ord 숫자가 아니라 SP명으로 한다(플랜 ord 라벨은 probe재번호/실 OrderSeq 혼용 — §11.2).
// ===========================================================================

/** 13스텝 해피패스 큐 — invoiceSeq/InvoiceNo 채번 에코 + 라인 Serl 에코를 스크립트한다. */
function pushInvoiceHappyQueue(driver, { invoiceSeq = 777, invoiceNo = 'X', serls = [1, 2] } = {}) {
  driver.state.queue.push(
    { recordset: [] }, // _SCOMGetCloseTypeQuery — PgmSeq=2002821 미등록 → 0행(§11.5)
    { recordset: [{ Status: 0, IDX_NO: 1 }] }, // _SCOMCloseCheck (마감 미발화 → Status=0 echo)
    { recordset: [{ Status: 0, IDX_NO: 1, InvoiceSeq: invoiceSeq, InvoiceNo: invoiceNo }] }, // _SSLInvoiceCheck 채번
    { recordset: serls.map((s, i) => ({ Status: 0, IDX_NO: i + 1, InvoiceSerl: s })) }, // _SSLInvoiceItemCheck
    { recordset: [] }, // _SLGWHStockEmpCheck
    { recordset: [] }, // _SSLDeleteInvoiceSum
    { recordset: [] }, // _SSLInvoiceDeleteSalesBill
    { recordset: [] }, // _SCOMConfirmDelete
    { recordset: [{ Status: 0 }] }, // _SSLInvoiceSave
    { recordset: serls.map(() => ({ Status: 0 })) }, // _SSLInvoiceItemSave
    { recordset: [] }, // _SSLCreateInvoiceSum
    { recordset: [] }, // _SCOMConfirmCreate
    { recordset: [] }, // _SCOMSourceDailySave
  );
}

const INVOICE_HEADER = { BizUnit: 100, InvoiceDate: '20260716', DeptSeq: 76, EmpSeq: 1547, CustSeq: 5 };
// `WHSeq`는 실 라인의 업무필드다(§7.3 — 점프SP 방출, 웹 전송). 실려 있어야 ord8 창고담당자 통제가
// 발화하므로 해피패스 픽스처가 13스텝을 도는 전제이기도 하다(WHSeq 없으면 ord8 BLANK 스킵).
const INVOICE_ITEMS = [
  { ItemSeq: 100, Qty: 6, STDQty: 6, WHSeq: 7, BomOrderSeq: 182, BomOrderSerl: 45 },
  { ItemSeq: 101, Qty: 12, STDQty: 12, WHSeq: 7, BomOrderSeq: 182, BomOrderSerl: 44 },
];

test('INVOICE_STEP_SERVICE_SEQ — per-step 맵 8종(flat 금지) + 기본값 2328(§11.2 실측 8/8 일치)', () => {
  assert.equal(INVOICE_PGM_SEQ, 2002821);
  assert.deepEqual(INVOICE_STEP_SERVICE_SEQ, {
    _SCOMGetCloseTypeQuery: 4960,
    _SCOMCloseCheck: 2639,
    _SLGWHStockEmpCheck: 935,
    _SSLDeleteInvoiceSum: 4784,
    _SSLCreateInvoiceSum: 4784,
    _SCOMConfirmDelete: 2609,
    _SCOMConfirmCreate: 2609,
    _SCOMSourceDailySave: 3181,
  });
  // 2328 계열 5스텝은 맵 미등재(=기본값 2328). 2327은 어떤 스텝의 ProcessServiceSeq도 아니다(봉투 전용).
  for (const sp of ['_SSLInvoiceCheck', '_SSLInvoiceItemCheck', '_SSLInvoiceDeleteSalesBill',
    '_SSLInvoiceSave', '_SSLInvoiceItemSave']) {
    assert.equal(INVOICE_STEP_SERVICE_SEQ[sp], undefined, `${sp}는 오버라이드 없음(기본 2328)`);
  }
});

test('INVOICE_WRITE_SP_WHITELIST — 실행 SP 13종(Lua 4스텝 제외)', () => {
  assert.equal(INVOICE_WRITE_SP_WHITELIST.size, 13);
  for (const sp of ['_SCOMGetCloseTypeQuery', '_SCOMCloseCheck', '_SSLInvoiceCheck', '_SSLInvoiceItemCheck',
    '_SLGWHStockEmpCheck', '_SSLDeleteInvoiceSum', '_SSLInvoiceDeleteSalesBill', '_SCOMConfirmDelete',
    '_SSLInvoiceSave', '_SSLInvoiceItemSave', '_SSLCreateInvoiceSum', '_SCOMConfirmCreate',
    '_SCOMSourceDailySave']) {
    assert.ok(INVOICE_WRITE_SP_WHITELIST.has(sp), `${sp} 화이트리스트 등재`);
  }
});

test('isInvoiceWriteEnabled 게이트 — 미설정/false 차단, "true"만 통과', () => {
  delete process.env.INVOICE_WRITE_ENABLED;
  assert.equal(isInvoiceWriteEnabled(), false);
  process.env.INVOICE_WRITE_ENABLED = 'false';
  assert.equal(isInvoiceWriteEnabled(), false);
  process.env.INVOICE_WRITE_ENABLED = 'true';
  assert.equal(isInvoiceWriteEnabled(), true);
  delete process.env.INVOICE_WRITE_ENABLED;
});

test('execInvoiceCreateChain — 게이트 off면 Transaction/execute 전에 차단', async () => {
  delete process.env.INVOICE_WRITE_ENABLED;
  const driver = installFakeSqlDriver();
  try {
    await assert.rejects(
      () => execInvoiceCreateChain({}, { header: INVOICE_HEADER, items: INVOICE_ITEMS }, 42),
      /INVOICE_WRITE_ENABLED/,
    );
    assert.equal(driver.state.calls.length, 0);
    assert.equal(driver.state.txInstances.length, 0);
  } finally {
    driver.restore();
  }
});

test('execInvoiceCreateChain — 13 SP 순서 + 스텝별 @ServiceSeq(기본 2328) + 채번 브리지 + commit', async () => {
  process.env.INVOICE_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  pushInvoiceHappyQueue(driver, { invoiceSeq: 777, invoiceNo: 'X', serls: [1, 2] });
  try {
    const result = await execInvoiceCreateChain({}, { header: INVOICE_HEADER, items: INVOICE_ITEMS }, 42);
    assert.equal(result.ok, true);
    assert.equal(result.invoiceSeq, 777, '채번 InvoiceSeq 반환');
    assert.equal(result.invoiceNo, 'X', '채번 InvoiceNo 반환');
    assert.deepEqual(driver.state.calls.map((c) => c.sp), [
      '_SCOMGetCloseTypeQuery', '_SCOMCloseCheck', '_SSLInvoiceCheck', '_SSLInvoiceItemCheck',
      '_SLGWHStockEmpCheck', '_SSLDeleteInvoiceSum', '_SSLInvoiceDeleteSalesBill', '_SCOMConfirmDelete',
      '_SSLInvoiceSave', '_SSLInvoiceItemSave', '_SSLCreateInvoiceSum', '_SCOMConfirmCreate',
      '_SCOMSourceDailySave',
    ]);
    for (const c of driver.state.calls) {
      assert.equal(c.serviceSeq, INVOICE_STEP_SERVICE_SEQ[c.sp] ?? 2328, `${c.sp} @ServiceSeq`);
      assert.equal(c.pgmSeq, 2002821);
      assert.equal(c.workingTag, '', '스칼라 @WorkingTag=""(per-row 게이트)');
    }
    // ★ 채번 브리지: _SSLInvoiceCheck 이후 스텝 봉투에 InvoiceSeq=777 (헤더+라인 전 행)
    const saveXml = driver.state.calls.find((c) => c.sp === '_SSLInvoiceSave').xmlDocument;
    assert.ok(saveXml.includes('<InvoiceSeq>777</InvoiceSeq>'));
    assert.ok(saveXml.includes('<InvoiceNo>X</InvoiceNo>'));
    const itemSaveXml = driver.state.calls.find((c) => c.sp === '_SSLInvoiceItemSave').xmlDocument;
    const block2 = itemSaveXml.slice(itemSaveXml.indexOf('<DataBlock2>'));
    assert.ok(block2.includes('<InvoiceSeq>777</InvoiceSeq>'), '라인에도 채번 InvoiceSeq(조인키)');
    assert.ok(block2.includes('<InvoiceSerl>1</InvoiceSerl>'));
    assert.ok(block2.includes('<InvoiceSerl>2</InvoiceSerl>'));
    // 채번 전 스텝(_SCOMGetCloseTypeQuery)엔 채번값이 없어야 한다(브리지 시점 확인)
    assert.ok(!driver.state.calls[0].xmlDocument.includes('<InvoiceSeq>777</InvoiceSeq>'));
    const tx = driver.state.txInstances[0];
    assert.equal(tx.committed, true);
    assert.equal(tx.rolledBack, false);
  } finally {
    driver.restore();
    delete process.env.INVOICE_WRITE_ENABLED;
  }
});

// ─── ord2 회귀 가드 (§11.3) — 무결성 직결 ─────────────────────────────────────
// 플랜 구지시(`CheckServiceSeq`/`CheckMethodSeq`/`CloseTypeSeq`/`TableName` 스탬프)는 2327 봉투 전용
// 필드라 2639 스키마(25열)에 없다 → `_SCAOpenXmlToTemp`가 조용히 버림 → 커서 JOIN 0행 → Status=0 →
// **에러 없이 마감기간 전표 생성**(회계 무결성 훼손). SP는 bare `ServiceSeq`/`MethodSeq`만 읽는다.
test('execInvoiceCreateChain — ord2 _SCOMCloseCheck: @2639 전용봉투 + bare 이름, Check*/TableName/JourMethod 미전송', async () => {
  process.env.INVOICE_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  pushInvoiceHappyQueue(driver);
  try {
    await execInvoiceCreateChain({}, { header: INVOICE_HEADER, items: INVOICE_ITEMS }, 42);
    const call = driver.state.calls.find((c) => c.sp === '_SCOMCloseCheck');
    assert.equal(call.serviceSeq, 2639);
    // 마감 커서 JOIN 키 — 비면 조용히 통과. 등록값은 _TCOMClosingDefineService(ServiceSeq=2327/MethodSeq=2)
    assert.match(call.xmlDocument, /<ServiceSeq>2327<\/ServiceSeq>/);
    assert.match(call.xmlDocument, /<MethodSeq>2<\/MethodSeq>/);
    assert.match(call.xmlDocument, /<Date>20260716<\/Date>/);
    assert.match(call.xmlDocument, /<DateYM>202607<\/DateYM>/);
    assert.match(call.xmlDocument, /<BizUnit>100<\/BizUnit>/);
    assert.match(call.xmlDocument, /<DeptSeq>76<\/DeptSeq>/);
    assert.match(call.xmlDocument, /<WorkingTag>A<\/WorkingTag>/);
    // 2639 스키마에 없는 열 = 조용히 버려짐 → 애초에 싣지 않는다. JourMethod는 스키마 밖인데 SP가
    // 직접 OPENXML로 읽어 4030004면 존재하지 않는 #TCOMClosingInfo 참조 → 전송 자체가 금지.
    for (const f of ['CheckServiceSeq', 'CheckMethodSeq', 'CloseTypeSeq', 'TableName', 'JourMethod',
      'UnitSeq', 'DtlUnitSeq', 'DateOld', 'BizUnitOld']) {
      assert.doesNotMatch(call.xmlDocument, new RegExp(`<${f}>`), `${f}는 @2639에 전송 금지`);
    }
    assert.doesNotMatch(call.xmlDocument, /<DataBlock2>/, 'm1은 DataBlock1만 읽음');
    // 헤더 업무필드가 새어들지 않는다(전용 봉투 = 공유 헤더봉투 아님)
    assert.doesNotMatch(call.xmlDocument, /<CustSeq>/);
  } finally {
    driver.restore();
    delete process.env.INVOICE_WRITE_ENABLED;
  }
});

test('buildInvoiceCloseCheckRows — bare 커서키 + Date/DateYM/BizUnit/DeptSeq (§11.3.5)', () => {
  assert.deepEqual(buildInvoiceCloseCheckRows({ InvoiceDate: '20260716', BizUnit: 100, DeptSeq: 76 }), [{
    WorkingTag: 'A', ServiceSeq: 2327, MethodSeq: 2,
    Date: '20260716', DateYM: '202607', BizUnit: 100, DeptSeq: 76,
  }]);
  assert.equal(buildInvoiceCloseCheckRows({ InvoiceDate: '20260716', BizUnit: 100 })[0].DeptSeq, 0,
    'DeptSeq 미공급은 0(선택 — 현재 마감정의 62 미사용)');
});

test('buildInvoiceCloseCheckRows — 커서키 원천(InvoiceDate/BizUnit)이 비면 throw(조용한 통과 금지)', () => {
  for (const bad of [{}, { BizUnit: 100 }, { InvoiceDate: '', BizUnit: 100 }, { InvoiceDate: '2026-07-16', BizUnit: 100 }]) {
    assert.throws(() => buildInvoiceCloseCheckRows(bad), /InvoiceDate/, `${JSON.stringify(bad)} → throw`);
  }
  for (const bad of [{ InvoiceDate: '20260716' }, { InvoiceDate: '20260716', BizUnit: 0 }, { InvoiceDate: '20260716', BizUnit: -1 }]) {
    assert.throws(() => buildInvoiceCloseCheckRows(bad), /BizUnit/, `${JSON.stringify(bad)} → throw`);
  }
});

// ─── ord6 Serl 브리지 — 키는 `IDX_NO` (§11.6 정정: `DataSeq` 아님) ────────────────
// SP: `SET InvoiceSerl = @MaxInvoiceSerl + IDX_NO` → 채번식이 IDX_NO에 의존한다.
test('execInvoiceCreateChain — ord6 Serl 브리지: echo가 IDX_NO 역순이어도 각 라인이 자기 IDX_NO의 Serl을 받음', async () => {
  process.env.INVOICE_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [] }, // GetCloseType
    { recordset: [{ Status: 0, IDX_NO: 1 }] }, // CloseCheck
    { recordset: [{ Status: 0, IDX_NO: 1, InvoiceSeq: 777, InvoiceNo: 'X' }] }, // InvoiceCheck
    { recordset: [ // ItemCheck echo — IDX_NO 역순 반환(배열 위치 가정이면 어긋난다)
      { Status: 0, IDX_NO: 2, InvoiceSerl: 12 },
      { Status: 0, IDX_NO: 1, InvoiceSerl: 11 },
    ] },
    { recordset: [] }, { recordset: [] }, { recordset: [] }, { recordset: [] },
    { recordset: [{ Status: 0 }] }, // InvoiceSave
    { recordset: [{ Status: 0 }, { Status: 0 }] }, // ItemSave
    { recordset: [] }, { recordset: [] }, { recordset: [] },
  );
  try {
    const result = await execInvoiceCreateChain({}, { header: INVOICE_HEADER, items: INVOICE_ITEMS }, 42);
    assert.equal(result.ok, true);
    const itemSaveXml = driver.state.calls.find((c) => c.sp === '_SSLInvoiceItemSave').xmlDocument;
    const rows = itemSaveXml.match(/<DataBlock2>.*?<\/DataBlock2>/g);
    assert.equal(rows.length, 2);
    // ItemSeq 100 = IDX_NO 1 → Serl 11 / ItemSeq 101 = IDX_NO 2 → Serl 12
    const r100 = rows.find((r) => r.includes('<ItemSeq>100</ItemSeq>'));
    const r101 = rows.find((r) => r.includes('<ItemSeq>101</ItemSeq>'));
    assert.ok(r100.includes('<InvoiceSerl>11</InvoiceSerl>'), 'IDX_NO=1 라인은 Serl 11');
    assert.ok(r101.includes('<InvoiceSerl>12</InvoiceSerl>'), 'IDX_NO=2 라인은 Serl 12');
  } finally {
    driver.restore();
    delete process.env.INVOICE_WRITE_ENABLED;
  }
});

test('execInvoiceCreateChain — ord6 Serl 브리지 방어: echo 행수 불일치 → throw+rollback, ItemSave 미실행', async () => {
  process.env.INVOICE_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [] },
    { recordset: [{ Status: 0, IDX_NO: 1 }] },
    { recordset: [{ Status: 0, IDX_NO: 1, InvoiceSeq: 777, InvoiceNo: 'X' }] },
    { recordset: [{ Status: 0, IDX_NO: 1, InvoiceSerl: 11 }] }, // 2행 입력인데 1행 echo
  );
  try {
    await assert.rejects(
      () => execInvoiceCreateChain({}, { header: INVOICE_HEADER, items: INVOICE_ITEMS }, 42),
      /행수/,
    );
    assert.deepEqual(driver.state.calls.map((c) => c.sp),
      ['_SCOMGetCloseTypeQuery', '_SCOMCloseCheck', '_SSLInvoiceCheck', '_SSLInvoiceItemCheck']);
    assert.equal(driver.state.txInstances[0].rolledBack, true);
    assert.equal(driver.state.txInstances[0].committed, false);
  } finally {
    driver.restore();
    delete process.env.INVOICE_WRITE_ENABLED;
  }
});

test('execInvoiceCreateChain — ord6 Serl 브리지 방어: IDX_NO 누락/Serl 비양의정수 → throw+rollback', async () => {
  for (const badEcho of [
    [{ Status: 0, IDX_NO: 5, InvoiceSerl: 11 }], // IDX_NO=1 없음
    [{ Status: 0, IDX_NO: 1, InvoiceSerl: 0 }], // Serl 비양의
  ]) {
    process.env.INVOICE_WRITE_ENABLED = 'true';
    const driver = installFakeSqlDriver();
    driver.state.queue.push(
      { recordset: [] },
      { recordset: [{ Status: 0, IDX_NO: 1 }] },
      { recordset: [{ Status: 0, IDX_NO: 1, InvoiceSeq: 777, InvoiceNo: 'X' }] },
      { recordset: badEcho },
    );
    try {
      await assert.rejects(
        () => execInvoiceCreateChain({}, { header: INVOICE_HEADER, items: [INVOICE_ITEMS[0]] }, 42),
        /IDX_NO/,
      );
      assert.equal(driver.state.calls.length, 4, '후속 미실행');
      assert.equal(driver.state.txInstances[0].rolledBack, true);
    } finally {
      driver.restore();
      delete process.env.INVOICE_WRITE_ENABLED;
    }
  }
});

test('execInvoiceCreateChain — ord5 채번 방어: echo에 InvoiceSeq/InvoiceNo 없으면 throw+rollback', async () => {
  for (const [badEcho, re] of [
    [[{ Status: 0, IDX_NO: 1, InvoiceNo: 'X' }], /InvoiceSeq/],
    [[{ Status: 0, IDX_NO: 1, InvoiceSeq: 0, InvoiceNo: 'X' }], /InvoiceSeq/],
    [[{ Status: 0, IDX_NO: 1, InvoiceSeq: 777 }], /InvoiceNo/],
  ]) {
    process.env.INVOICE_WRITE_ENABLED = 'true';
    const driver = installFakeSqlDriver();
    driver.state.queue.push(
      { recordset: [] },
      { recordset: [{ Status: 0, IDX_NO: 1 }] },
      { recordset: badEcho },
    );
    try {
      await assert.rejects(
        () => execInvoiceCreateChain({}, { header: INVOICE_HEADER, items: INVOICE_ITEMS }, 42),
        re,
      );
      assert.equal(driver.state.calls.length, 3, '채번 실패 → 후속 미실행');
      assert.equal(driver.state.txInstances[0].rolledBack, true);
    } finally {
      driver.restore();
      delete process.env.INVOICE_WRITE_ENABLED;
    }
  }
});

// ─── ord16 진행연결 전용 봉투 (§11.6 — ToTableSeq=18 메타+실데이터 2중 확증) ────────
test('execInvoiceCreateChain — ord16 _SCOMSourceDailySave: @3181 전용봉투 DataBlock1(To 18/ToSeq/ToSerl), DataBlock2 없음', async () => {
  process.env.INVOICE_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  pushInvoiceHappyQueue(driver, { invoiceSeq: 777, invoiceNo: 'X', serls: [11, 12] });
  try {
    const result = await execInvoiceCreateChain({}, { header: INVOICE_HEADER, items: INVOICE_ITEMS }, 42);
    assert.equal(result.ok, true);
    const src = driver.state.calls.find((c) => c.sp === '_SCOMSourceDailySave');
    assert.equal(src.serviceSeq, 3181);
    assert.equal(src.pgmSeq, 2002821);
    assert.equal((src.xmlDocument.match(/<DataBlock1>/g) || []).length, 2, '라인 1:1 링크행 2건');
    assert.doesNotMatch(src.xmlDocument, /<DataBlock2>/, '전용 봉투 — 라인 블록 없음');
    assert.match(src.xmlDocument, /<FromTableSeq>2000006<\/FromTableSeq>/);
    assert.match(src.xmlDocument, /<ToTableSeq>18<\/ToTableSeq>/);
    assert.match(src.xmlDocument, /<ToSeq>777<\/ToSeq>/);
    assert.match(src.xmlDocument, /<ToSerl>11<\/ToSerl>/);
    assert.match(src.xmlDocument, /<ToSerl>12<\/ToSerl>/);
    assert.match(src.xmlDocument, /<FromSeq>182<\/FromSeq>/);
    assert.match(src.xmlDocument, /<FromSerl>45<\/FromSerl>/);
    assert.match(src.xmlDocument, /<FromSerl>44<\/FromSerl>/);
    // itemRows 불변(fresh 객체) — ItemSave의 DataBlock2에 From*/To* 링크필드가 새지 않는다
    const itemSaveXml = driver.state.calls.find((c) => c.sp === '_SSLInvoiceItemSave').xmlDocument;
    assert.doesNotMatch(itemSaveXml, /<FromTableSeq>/);
    assert.doesNotMatch(itemSaveXml, /<ToTableSeq>/);
  } finally {
    driver.restore();
    delete process.env.INVOICE_WRITE_ENABLED;
  }
});

test('execInvoiceCreateChain — ord15 BLANK 가드: 링크행 0건이면 ord16 미실행(데스크톱 GotoIndex BLANK 등가)', async () => {
  process.env.INVOICE_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [] },
    { recordset: [{ Status: 0, IDX_NO: 1 }] },
    { recordset: [{ Status: 0, IDX_NO: 1, InvoiceSeq: 555, InvoiceNo: 'N9' }] },
    { recordset: [{ Status: 0, IDX_NO: 1, InvoiceSerl: 1 }] },
    { recordset: [] }, { recordset: [] }, { recordset: [] }, { recordset: [] },
    { recordset: [{ Status: 0 }] },
    { recordset: [{ Status: 0 }] },
    { recordset: [] },
    { recordset: [] }, // ConfirmCreate — 마지막. SourceDailySave는 호출되지 않아야 한다
  );
  try {
    // BomOrderSeq 없음(sourceless) → 링크행 0. WHSeq는 실어 ord8은 정상 실행(이 테스트의 대상은 ord16 가드)
    const result = await execInvoiceCreateChain(
      {}, { header: INVOICE_HEADER, items: [{ ItemSeq: 1, Qty: 3, STDQty: 3, WHSeq: 7 }] }, 42,
    );
    assert.equal(result.ok, true, 'sourceless여도 생성은 정상 커밋(graceful)');
    assert.equal(result.invoiceSeq, 555);
    assert.equal(driver.state.calls.length, 12, 'ord16 스킵 → 12 SP만 실행');
    assert.ok(!driver.state.calls.some((c) => c.sp === '_SCOMSourceDailySave'), 'ord16 미실행');
    assert.equal(driver.state.txInstances[0].committed, true);
  } finally {
    driver.restore();
    delete process.env.INVOICE_WRITE_ENABLED;
  }
});

test('buildInvoiceSourceDailyRows — N 라인 → N 링크행, FromSeq≤0은 skip(graceful), 원본 불변', () => {
  const itemRows = [
    { ItemSeq: 100, Qty: 6, STDQty: 6, InvoiceSerl: 11, BomOrderSeq: 182, BomOrderSerl: 45 },
    { ItemSeq: 101, Qty: 9, STDQty: 9, InvoiceSerl: 12 }, // sourceless → skip
    { ItemSeq: 102, Qty: 1, STDQty: 1, InvoiceSerl: 13, BomOrderSeq: 0 }, // FromSeq=0 → skip
  ];
  const snapshot = JSON.stringify(itemRows);
  const rows = buildInvoiceSourceDailyRows(itemRows, 777);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], {
    WorkingTag: 'A',
    FromTableSeq: 2000006, FromSeq: 182, FromSerl: 45, FromSubSerl: 0,
    ToTableSeq: 18, ToSeq: 777, ToSerl: 11, ToSubSerl: 0,
    FromQty: 6, FromSTDQty: 6, FromAmt: 0, FromVAT: 0,
    ToQty: 6, ToSTDQty: 6, PrevFromTableSeq: 0,
  });
  assert.equal(JSON.stringify(itemRows), snapshot, '원본 itemRows 불변(fresh 객체)');
  assert.deepEqual(buildInvoiceSourceDailyRows([], 777), []);
  assert.deepEqual(buildInvoiceSourceDailyRows(undefined, 777), []);
});

// ─── [sl-parts-auto Phase2 Task3] opts.sourceLinks 파라미터화 — 후방호환 특성화 테스트 ───
// opts 미지정 = 기존 BOM오더(2000006) 동작과 바이트 동일해야 한다(무회귀 못박기).
// opts.sourceLinks 지정 시 FromTableSeq=19(수주 원천) 등 호출자 지정 링크로 봉투가 구성된다.

test('buildInvoiceSourceDailyRows — opts 미지정 시 기존 출력과 완전 동일(후방호환 락)', () => {
  const itemRows = [
    { ItemSeq: 100, Qty: 6, STDQty: 6, InvoiceSerl: 11, BomOrderSeq: 182, BomOrderSerl: 45 },
    { ItemSeq: 101, Qty: 9, STDQty: 9, InvoiceSerl: 12 },
    { ItemSeq: 102, Qty: 1, STDQty: 1, InvoiceSerl: 13, BomOrderSeq: 0 },
  ];
  const withoutOpts = buildInvoiceSourceDailyRows(itemRows, 777);
  const withUndefinedOpts = buildInvoiceSourceDailyRows(itemRows, 777, undefined);
  const withEmptyOpts = buildInvoiceSourceDailyRows(itemRows, 777, {});
  const expected = [{
    WorkingTag: 'A',
    FromTableSeq: 2000006, FromSeq: 182, FromSerl: 45, FromSubSerl: 0,
    ToTableSeq: 18, ToSeq: 777, ToSerl: 11, ToSubSerl: 0,
    FromQty: 6, FromSTDQty: 6, FromAmt: 0, FromVAT: 0,
    ToQty: 6, ToSTDQty: 6, PrevFromTableSeq: 0,
  }];
  assert.deepEqual(withoutOpts, expected, 'opts 파라미터 자체를 안 넘긴 호출 — 기존 시그니처 그대로');
  assert.deepEqual(withUndefinedOpts, expected, 'opts=undefined — 3번째 인자를 명시해도 동일');
  assert.deepEqual(withEmptyOpts, expected, 'opts={}(sourceLinks 없음) — 기존 경로로 폴백');
});

test('buildInvoiceSourceDailyRows — opts.sourceLinks 지정 시 FromTableSeq=19 등 링크값 반영, itemRows와 인덱스 1:1 대응', () => {
  const itemRows = [
    { ItemSeq: 100, Qty: 999, STDQty: 999, InvoiceSerl: 11, BomOrderSeq: 182, BomOrderSerl: 45 }, // BomOrder* 무시돼야 함
    { ItemSeq: 101, Qty: 888, STDQty: 888, InvoiceSerl: 12 },
  ];
  const sourceLinks = [
    { fromTableSeq: 19, fromSeq: 5001, fromSerl: 3, qty: 6 },
    { fromTableSeq: 19, fromSeq: 5002, fromSerl: 4, qty: 9 },
  ];
  const rows = buildInvoiceSourceDailyRows(itemRows, 777, { sourceLinks });
  assert.deepEqual(rows, [
    {
      WorkingTag: 'A',
      FromTableSeq: 19, FromSeq: 5001, FromSerl: 3, FromSubSerl: 0,
      ToTableSeq: 18, ToSeq: 777, ToSerl: 11, ToSubSerl: 0,
      FromQty: 6, FromSTDQty: 999, FromAmt: 0, FromVAT: 0,
      ToQty: 6, ToSTDQty: 999, PrevFromTableSeq: 0,
    },
    {
      WorkingTag: 'A',
      FromTableSeq: 19, FromSeq: 5002, FromSerl: 4, FromSubSerl: 0,
      ToTableSeq: 18, ToSeq: 777, ToSerl: 12, ToSubSerl: 0,
      FromQty: 9, FromSTDQty: 888, FromAmt: 0, FromVAT: 0,
      ToQty: 9, ToSTDQty: 888, PrevFromTableSeq: 0,
    },
  ], 'FromQty/ToQty는 link.qty에서, FromSTDQty/ToSTDQty는 itemRows.STDQty에서(원 함수와 동일 규칙), From*는 link에서, ToSerl은 itemRows에서');
});

test('buildInvoiceSourceDailyRows — opts.sourceLinks: fromSeq≤0인 링크는 skip(원 함수 sourceless-skip과 동일 판정, 길이는 일치)', () => {
  // ⚠ 리뷰 하드닝 이전엔 "링크 없는 인덱스"도 skip 대상이었으나, 길이 불일치 fail-loud 가드 도입 후
  // sourceLinks/itemRows 길이는 반드시 일치해야 한다(불일치는 아래 별도 throw 테스트가 검증) —
  // 이 테스트는 길이가 일치하는 상태에서 fromSeq<=0 skip 판정만 검증한다.
  const itemRows = [
    { ItemSeq: 100, Qty: 6, STDQty: 6, InvoiceSerl: 11 },
    { ItemSeq: 101, Qty: 9, STDQty: 9, InvoiceSerl: 12 },
  ];
  const sourceLinks = [
    { fromTableSeq: 19, fromSeq: 0, fromSerl: 1, qty: 6 }, // fromSeq=0 → skip
    { fromTableSeq: 19, fromSeq: 5002, fromSerl: 4, qty: 9 },
  ];
  const rows = buildInvoiceSourceDailyRows(itemRows, 777, { sourceLinks });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].FromSeq, 5002);
  assert.equal(rows[0].ToSerl, 12);
});

// ─── 리뷰 하드닝(Important/Minor) — 길이 불일치 fail-loud + 필드 정수/유한수 검증 ───

test('buildInvoiceSourceDailyRows — opts.sourceLinks 길이 불일치(links 2, items 3) → throw(라인별 조용한 오염 차단)', () => {
  const itemRows = [
    { ItemSeq: 100, Qty: 6, STDQty: 6, InvoiceSerl: 11 },
    { ItemSeq: 101, Qty: 9, STDQty: 9, InvoiceSerl: 12 },
    { ItemSeq: 102, Qty: 1, STDQty: 1, InvoiceSerl: 13 },
  ];
  const sourceLinks = [
    { fromTableSeq: 19, fromSeq: 5001, fromSerl: 3, qty: 6 },
    { fromTableSeq: 19, fromSeq: 5002, fromSerl: 4, qty: 9 },
  ];
  assert.throws(
    () => buildInvoiceSourceDailyRows(itemRows, 777, { sourceLinks }),
    /sourceLinks\/itemRows 길이 불일치: links=2 items=3/,
    '인덱스 1:1 대응 위반 — 조용히 라인이 뒤바뀌거나 누락되는 대신 즉시 throw',
  );
});

test('buildInvoiceSourceDailyRows — opts.sourceLinks=[] + itemRows 비어있지 않음 → 길이 가드가 자동 throw(의도된 fail-loud)', () => {
  const itemRows = [{ ItemSeq: 100, Qty: 6, STDQty: 6, InvoiceSerl: 11 }];
  assert.throws(
    () => buildInvoiceSourceDailyRows(itemRows, 777, { sourceLinks: [] }),
    /sourceLinks\/itemRows 길이 불일치: links=0 items=1/,
    '모든 명세서 라인은 수주 라인 원천이라 링크가 항상 있어야 함 — 빈 링크는 버그',
  );
});

test('buildInvoiceSourceDailyRows — opts.sourceLinks 필드가 정수 아님(undefined/NaN) → throw(fromTableSeq/fromSeq/fromSerl/qty 각각)', () => {
  const itemRows = [
    { ItemSeq: 100, Qty: 6, STDQty: 6, InvoiceSerl: 11 },
    { ItemSeq: 101, Qty: 9, STDQty: 9, InvoiceSerl: 12 },
  ];
  assert.throws(
    () => buildInvoiceSourceDailyRows(itemRows, 777, {
      sourceLinks: [
        { fromSeq: 5001, fromSerl: 3, qty: 6 }, // fromTableSeq 누락(undefined)
        { fromTableSeq: 19, fromSeq: 5002, fromSerl: 4, qty: 9 },
      ],
    }),
    /sourceLinks\[0\]\.fromTableSeq가 정수가 아님/,
    'fromTableSeq undefined → throw',
  );
  assert.throws(
    () => buildInvoiceSourceDailyRows(itemRows, 777, {
      sourceLinks: [
        { fromTableSeq: 19, fromSeq: Number.NaN, fromSerl: 3, qty: 6 },
        { fromTableSeq: 19, fromSeq: 5002, fromSerl: 4, qty: 9 },
      ],
    }),
    /sourceLinks\[0\]\.fromSeq가 정수가 아님/,
    'fromSeq=NaN → throw',
  );
  assert.throws(
    () => buildInvoiceSourceDailyRows(itemRows, 777, {
      sourceLinks: [
        { fromTableSeq: 19, fromSeq: 5001, qty: 6 }, // fromSerl 누락(undefined)
        { fromTableSeq: 19, fromSeq: 5002, fromSerl: 4, qty: 9 },
      ],
    }),
    /sourceLinks\[0\]\.fromSerl이 정수가 아님/,
    'fromSerl undefined → throw',
  );
  assert.throws(
    () => buildInvoiceSourceDailyRows(itemRows, 777, {
      sourceLinks: [
        { fromTableSeq: 19, fromSeq: 5001, fromSerl: 3, qty: undefined }, // qty 누락
        { fromTableSeq: 19, fromSeq: 5002, fromSerl: 4, qty: 9 },
      ],
    }),
    /sourceLinks\[0\]\.qty가 유한수가 아님/,
    'qty undefined → throw',
  );
});

test('buildInvoiceSourceDailyRows — opts.sourceLinks 정상 케이스(길이 일치 + 유효 정수) → 기존대로 FromTableSeq=19 봉투 생성(회귀 확인)', () => {
  const itemRows = [
    { ItemSeq: 100, Qty: 6, STDQty: 6, InvoiceSerl: 11 },
  ];
  const sourceLinks = [
    { fromTableSeq: 19, fromSeq: 5001, fromSerl: 3, qty: 6 },
  ];
  const rows = buildInvoiceSourceDailyRows(itemRows, 777, { sourceLinks });
  assert.deepEqual(rows, [{
    WorkingTag: 'A',
    FromTableSeq: 19, FromSeq: 5001, FromSerl: 3, FromSubSerl: 0,
    ToTableSeq: 18, ToSeq: 777, ToSerl: 11, ToSubSerl: 0,
    FromQty: 6, FromSTDQty: 6, FromAmt: 0, FromVAT: 0,
    ToQty: 6, ToSTDQty: 6, PrevFromTableSeq: 0,
  }]);
});

test('execInvoiceCreateChain — opts.sourceLinks가 ord16 봉투에 반영됨(FromTableSeq=19), opts 없는 나머지 12스텝은 무영향', async () => {
  process.env.INVOICE_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  pushInvoiceHappyQueue(driver, { invoiceSeq: 777, invoiceNo: 'X', serls: [11, 12] });
  try {
    const sourceLinks = [
      { fromTableSeq: 19, fromSeq: 9001, fromSerl: 1, qty: 6 },
      { fromTableSeq: 19, fromSeq: 9002, fromSerl: 2, qty: 12 },
    ];
    const result = await execInvoiceCreateChain(
      {}, { header: INVOICE_HEADER, items: INVOICE_ITEMS }, 42, { sourceLinks },
    );
    assert.equal(result.ok, true);
    assert.deepEqual(driver.state.calls.map((c) => c.sp), [
      '_SCOMGetCloseTypeQuery', '_SCOMCloseCheck', '_SSLInvoiceCheck', '_SSLInvoiceItemCheck',
      '_SLGWHStockEmpCheck', '_SSLDeleteInvoiceSum', '_SSLInvoiceDeleteSalesBill', '_SCOMConfirmDelete',
      '_SSLInvoiceSave', '_SSLInvoiceItemSave', '_SSLCreateInvoiceSum', '_SCOMConfirmCreate',
      '_SCOMSourceDailySave',
    ], '13 SP 순서 무변경(opts는 ord16 봉투 구성에만 개입)');
    const src = driver.state.calls.find((c) => c.sp === '_SCOMSourceDailySave');
    assert.match(src.xmlDocument, /<FromTableSeq>19<\/FromTableSeq>/, 'sourceLinks 지정 시 FromTableSeq=19(BOM오더 2000006 아님)');
    assert.match(src.xmlDocument, /<FromSeq>9001<\/FromSeq>/);
    assert.match(src.xmlDocument, /<FromSeq>9002<\/FromSeq>/);
    assert.doesNotMatch(src.xmlDocument, /<FromTableSeq>2000006<\/FromTableSeq>/, '기본 BOM오더 상수가 새지 않음');
    // ord16 이외 스텝(예: _SSLInvoiceItemSave)은 opts와 무관 — 기존 봉투 그대로
    const itemSaveXml = driver.state.calls.find((c) => c.sp === '_SSLInvoiceItemSave').xmlDocument;
    assert.doesNotMatch(itemSaveXml, /<FromTableSeq>/, 'opts는 ord16 외 스텝 봉투에 영향 없음');
  } finally {
    driver.restore();
    delete process.env.INVOICE_WRITE_ENABLED;
  }
});

// ─── ord14 확정생성 (§11.5/§11.6 — TableName은 2639가 아니라 여기 2609 동반) ────────
test('execInvoiceCreateChain — ord14 _SCOMConfirmCreate: @2609 + CfmSeq=채번 invoiceSeq + TableName=_TSLInvoice', async () => {
  process.env.INVOICE_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  pushInvoiceHappyQueue(driver, { invoiceSeq: 777, invoiceNo: 'X' });
  try {
    await execInvoiceCreateChain({}, { header: INVOICE_HEADER, items: INVOICE_ITEMS }, 42);
    const crt = driver.state.calls.find((c) => c.sp === '_SCOMConfirmCreate');
    assert.equal(crt.serviceSeq, 2609);
    assert.match(crt.xmlDocument, /<CfmSeq>777<\/CfmSeq>/, 'C2식 헤더 as-is면 CfmSeq=0 고아가 조용히 생성된다');
    assert.match(crt.xmlDocument, /<TableName>_TSLInvoice<\/TableName>/, '비면 TableName_Confirm이 _Confirm → 확정행 조용한 누락');
    assert.match(crt.xmlDocument, /<CfmSerl>0<\/CfmSerl>/);
    assert.match(crt.xmlDocument, /<CfmSubSerl>0<\/CfmSubSerl>/);
    assert.doesNotMatch(crt.xmlDocument, /<DataBlock2>/, '확정행 전용 봉투');
    assert.doesNotMatch(crt.xmlDocument, /<CustSeq>/, '헤더 필드 미유입');
    // ord10 ConfirmDelete는 공유 봉투 + @2609만 교정(K-WF ord11 ParametersType=146001 = 원본 inputData)
    const del = driver.state.calls.find((c) => c.sp === '_SCOMConfirmDelete');
    assert.equal(del.serviceSeq, 2609);
    assert.match(del.xmlDocument, /<DataBlock1>/);
  } finally {
    driver.restore();
    delete process.env.INVOICE_WRITE_ENABLED;
  }
});

test('buildInvoiceConfirmCreateRows — CfmSeq=채번 invoiceSeq 1행 / 이상값은 빈 배열(CfmSeq=0 고아 차단)', () => {
  assert.deepEqual(buildInvoiceConfirmCreateRows(346943), [{
    WorkingTag: 'A', TableName: '_TSLInvoice', CfmSeq: 346943, CfmSerl: 0, CfmSubSerl: 0,
  }]);
  for (const bad of [0, -1, null, undefined, NaN, 'abc', 1.5]) {
    assert.deepEqual(buildInvoiceConfirmCreateRows(bad), [], `invoiceSeq=${String(bad)}는 빈 배열`);
  }
});

test('execInvoiceCreateChain — 중간 스텝(_SSLInvoiceSave) Status≠0 → rollback + 후속 미실행 + ok:false', async () => {
  process.env.INVOICE_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [] },
    { recordset: [{ Status: 0, IDX_NO: 1 }] },
    { recordset: [{ Status: 0, IDX_NO: 1, InvoiceSeq: 777, InvoiceNo: 'X' }] },
    { recordset: [{ Status: 0, IDX_NO: 1, InvoiceSerl: 1 }, { Status: 0, IDX_NO: 2, InvoiceSerl: 2 }] },
    { recordset: [] }, { recordset: [] }, { recordset: [] }, { recordset: [] },
    { recordset: [{ Status: 8001, Result: '필수값 누락' }] }, // _SSLInvoiceSave 실패
  );
  try {
    const result = await execInvoiceCreateChain({}, { header: INVOICE_HEADER, items: INVOICE_ITEMS }, 42);
    assert.equal(result.ok, false);
    assert.equal(firstErrorMessage(result.rows), '필수값 누락');
    assert.equal(driver.state.calls.length, 9, '실패 스텝까지만(후속 4 SP 미실행)');
    assert.equal(driver.state.calls.at(-1).sp, '_SSLInvoiceSave');
    assert.equal(driver.state.txInstances[0].rolledBack, true);
    assert.equal(driver.state.txInstances[0].committed, false);
  } finally {
    driver.restore();
    delete process.env.INVOICE_WRITE_ENABLED;
  }
});

test('execInvoiceCreateChain — 마감 거부(ord2 Status≠0) → 즉시 rollback, 채번 SP 미실행', async () => {
  process.env.INVOICE_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [] },
    { recordset: [{ Status: 1001, Result: '마감된 기간입니다.' }] }, // _SCOMCloseCheck 거부
  );
  try {
    const result = await execInvoiceCreateChain({}, { header: INVOICE_HEADER, items: INVOICE_ITEMS }, 42);
    assert.equal(result.ok, false);
    assert.equal(firstErrorMessage(result.rows), '마감된 기간입니다.');
    assert.equal(driver.state.calls.length, 2);
    assert.ok(!driver.state.calls.some((c) => c.sp === '_SSLInvoiceCheck'), '채번 미실행');
    assert.equal(driver.state.txInstances[0].rolledBack, true);
  } finally {
    driver.restore();
    delete process.env.INVOICE_WRITE_ENABLED;
  }
});

test('execInvoiceCreateChain — WorkingTag 서버강제: 호출자가 D를 넣어도 전 행 A로 전송', async () => {
  process.env.INVOICE_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  pushInvoiceHappyQueue(driver);
  try {
    await execInvoiceCreateChain(
      {},
      {
        header: { ...INVOICE_HEADER, WorkingTag: 'D' },
        items: INVOICE_ITEMS.map((it) => ({ ...it, WorkingTag: 'D' })),
      },
      42,
    );
    for (const c of driver.state.calls) {
      assert.doesNotMatch(c.xmlDocument, /<WorkingTag>D<\/WorkingTag>/, `${c.sp}: 호출자 D 무시`);
    }
    const saveXml = driver.state.calls.find((c) => c.sp === '_SSLInvoiceSave').xmlDocument;
    assert.match(saveXml, /<WorkingTag>A<\/WorkingTag>/);
  } finally {
    driver.restore();
    delete process.env.INVOICE_WRITE_ENABLED;
  }
});

// ===========================================================================
// Task 7 FIX — 리뷰 3결함 회귀 가드 (전부 「조용한 오염/저장불가」 클래스)
// ===========================================================================

// ─── [FIX1] IDX_NO 서버강제 — 부분선택 저장불가 (§6.1 #1: 점프SP가 IDX_NO를 실제 방출) ──
// 점프 grid 행을 그대로 넘기면 호출자 IDX_NO가 블록 채번을 덮어쓴다. 전량선택(1..N 연속)은
// 우연히 동작하나 부분선택(IDX_NO={3,7})이면 SP는 `@Max+3/+7`로 채번, 브리지는 i+1(1,2)로
// 조회 → 매칭 실패 → throw → 저장 불가.
test('execInvoiceCreateChain — [FIX1] 부분선택: 점프행의 IDX_NO(3,7)를 봉투가 1,2로 정규화(서버강제)', async () => {
  process.env.INVOICE_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  pushInvoiceHappyQueue(driver, { invoiceSeq: 777, invoiceNo: 'X', serls: [21, 22] });
  try {
    // 점프 grid 부분선택 재현 — 3행/7행만 고른 상태
    const partial = [
      { ...INVOICE_ITEMS[0], IDX_NO: 3 },
      { ...INVOICE_ITEMS[1], IDX_NO: 7 },
    ];
    const result = await execInvoiceCreateChain({}, { header: INVOICE_HEADER, items: partial }, 42);
    assert.equal(result.ok, true, '부분선택도 정상 저장(브리지 매칭 성공)');
    const itemCheck = driver.state.calls.find((c) => c.sp === '_SSLInvoiceItemCheck');
    const b2 = itemCheck.xmlDocument.slice(itemCheck.xmlDocument.indexOf('<DataBlock2>'));
    assert.match(b2, /<IDX_NO>1<\/IDX_NO>/, '블록 채번 1');
    assert.match(b2, /<IDX_NO>2<\/IDX_NO>/, '블록 채번 2');
    assert.doesNotMatch(b2, /<IDX_NO>3<\/IDX_NO>/, '호출자 IDX_NO=3 무시(서버강제)');
    assert.doesNotMatch(b2, /<IDX_NO>7<\/IDX_NO>/, '호출자 IDX_NO=7 무시(서버강제)');
    // Serl 브리지가 정규화된 IDX_NO로 매칭 → 라인에 Serl 스탬프
    const itemSaveXml = driver.state.calls.find((c) => c.sp === '_SSLInvoiceItemSave').xmlDocument;
    assert.match(itemSaveXml, /<InvoiceSerl>21<\/InvoiceSerl>/);
    assert.match(itemSaveXml, /<InvoiceSerl>22<\/InvoiceSerl>/);
  } finally {
    driver.restore();
    delete process.env.INVOICE_WRITE_ENABLED;
  }
});

// ─── [FIX2] 초기 InvoiceSerl=0 서버강제 ────────────────────────────────────
// `_SSLInvoiceItemCheck`는 `InvoiceSerl = 0 OR IS NULL`인 행만 채번한다(controller 실측).
// 호출자가 Serl을 실으면 SP가 채번을 건너뛰고 그 값이 에코 → 브리지는 양의정수라 통과 →
// 클라이언트가 Serl을 좌우한다. 실행기가 `.206` 직전 마지막 방어선.
test('execInvoiceCreateChain — [FIX2] 호출자 InvoiceSerl=99를 무시하고 봉투에 0으로 전송(SP 채번 조건 보존)', async () => {
  process.env.INVOICE_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  pushInvoiceHappyQueue(driver, { invoiceSeq: 777, invoiceNo: 'X', serls: [1, 2] });
  try {
    const spoofed = INVOICE_ITEMS.map((it) => ({ ...it, InvoiceSerl: 99 }));
    const result = await execInvoiceCreateChain({}, { header: INVOICE_HEADER, items: spoofed }, 42);
    assert.equal(result.ok, true);
    const itemCheck = driver.state.calls.find((c) => c.sp === '_SSLInvoiceItemCheck');
    assert.match(itemCheck.xmlDocument, /<InvoiceSerl>0<\/InvoiceSerl>/, 'ItemCheck 입력은 Serl=0(채번 조건)');
    assert.doesNotMatch(itemCheck.xmlDocument, /<InvoiceSerl>99<\/InvoiceSerl>/, '호출자 Serl 무시');
    // 채번 후(ItemSave)엔 에코 Serl이 실린다 — 99가 아니라 SP가 준 1/2
    const itemSaveXml = driver.state.calls.find((c) => c.sp === '_SSLInvoiceItemSave').xmlDocument;
    assert.doesNotMatch(itemSaveXml, /<InvoiceSerl>99<\/InvoiceSerl>/);
    assert.match(itemSaveXml, /<InvoiceSerl>1<\/InvoiceSerl>/);
    assert.match(itemSaveXml, /<InvoiceSerl>2<\/InvoiceSerl>/);
  } finally {
    driver.restore();
    delete process.env.INVOICE_WRITE_ENABLED;
  }
});

// ─── [FIX3] ord8 _SLGWHStockEmpCheck 전용 봉투 @935 — 창고담당자 통제 ──────────
// 935/DataBlock1(7열)엔 WHSeq가 있으나 **2328/DataBlock1(헤더 101열)엔 WHSeq가 없다**(§1.1/§1.5).
// 공유 헤더봉투를 넘기면 WHSeq=NULL → `WHERE WHSeq <> 0`이 UNKNOWN → IF EXISTS 거짓 →
// UPDATE 0회 → Status=0 → **에러 없이 조용히 통과**(ord2와 동일 클래스).
test('execInvoiceCreateChain — [FIX3] ord8 _SLGWHStockEmpCheck: @935 전용봉투 DataBlock1(라인 WHSeq), DataBlock2/헤더필드 없음', async () => {
  process.env.INVOICE_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  pushInvoiceHappyQueue(driver, { invoiceSeq: 777, invoiceNo: 'X', serls: [1, 2] });
  try {
    const items = [
      { ...INVOICE_ITEMS[0], WHSeq: 12 },
      { ...INVOICE_ITEMS[1], WHSeq: 34 },
    ];
    const result = await execInvoiceCreateChain({}, { header: INVOICE_HEADER, items }, 42);
    assert.equal(result.ok, true);
    const wh = driver.state.calls.find((c) => c.sp === '_SLGWHStockEmpCheck');
    assert.equal(wh.serviceSeq, 935, '@ServiceSeq=935');
    assert.equal(wh.pgmSeq, 2002821);
    assert.match(wh.xmlDocument, /<WHSeq>12<\/WHSeq>/, '라인 WHSeq 전송(통제 발화 원천)');
    assert.match(wh.xmlDocument, /<WHSeq>34<\/WHSeq>/);
    assert.match(wh.xmlDocument, /<EmpSeq>1547<\/EmpSeq>/, 'EmpSeq 비0(SP 활성화 게이트 A.EmpSeq<>0)');
    assert.doesNotMatch(wh.xmlDocument, /<DataBlock2>/, '전용 봉투 — 라인 블록 없음');
    // negative: 935 스키마(7열) 밖 헤더필드가 실리면 _SCAOpenXmlToTemp가 조용히 버린다
    assert.doesNotMatch(wh.xmlDocument, /<CustSeq>/, '헤더 전용필드 미전송');
    assert.doesNotMatch(wh.xmlDocument, /<InvoiceDate>/);
    assert.doesNotMatch(wh.xmlDocument, /<BizUnit>/);
    // itemRows 불변 — 후속 ItemSave DataBlock2가 오염되지 않는다
    const itemSaveXml = driver.state.calls.find((c) => c.sp === '_SSLInvoiceItemSave').xmlDocument;
    assert.match(itemSaveXml, /<WHSeq>12<\/WHSeq>/, '라인 저장엔 WHSeq 정상 유지');
  } finally {
    driver.restore();
    delete process.env.INVOICE_WRITE_ENABLED;
  }
});

test('execInvoiceCreateChain — [FIX3] ord8 BLANK 가드: 유효 WHSeq 라인 0건이면 미실행(통제 대상 0 = 우회 아님)', async () => {
  process.env.INVOICE_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [] },
    { recordset: [{ Status: 0, IDX_NO: 1 }] },
    { recordset: [{ Status: 0, IDX_NO: 1, InvoiceSeq: 555, InvoiceNo: 'N9' }] },
    { recordset: [{ Status: 0, IDX_NO: 1, InvoiceSerl: 1 }] },
    // _SLGWHStockEmpCheck는 호출되지 않아야 한다 → 이하 큐가 한 칸씩 당겨진다
    { recordset: [] }, { recordset: [] }, { recordset: [] },
    { recordset: [{ Status: 0 }] },
    { recordset: [{ Status: 0 }] },
    { recordset: [] }, { recordset: [] }, { recordset: [] },
  );
  try {
    const result = await execInvoiceCreateChain(
      {},
      { header: INVOICE_HEADER, items: [{ ItemSeq: 1, Qty: 3, STDQty: 3, WHSeq: 0, BomOrderSeq: 9, BomOrderSerl: 1 }] },
      42,
    );
    assert.equal(result.ok, true);
    assert.ok(!driver.state.calls.some((c) => c.sp === '_SLGWHStockEmpCheck'), 'WHSeq≤0만 → ord8 미실행');
    assert.equal(driver.state.txInstances[0].committed, true);
  } finally {
    driver.restore();
    delete process.env.INVOICE_WRITE_ENABLED;
  }
});

test('buildInvoiceWHEmpCheckRows — distinct WHSeq 1행/창고, WHSeq≤0 skip, EmpSeq 라인우선→헤더폴백, 원본 불변', () => {
  const itemRows = [
    { ItemSeq: 1, WHSeq: 12, EmpSeq: 900 }, // 라인 EmpSeq 우선
    { ItemSeq: 2, WHSeq: 12, EmpSeq: 900 }, // 동일 창고 → distinct로 1행
    { ItemSeq: 3, WHSeq: 34 }, // 라인 EmpSeq 없음 → 헤더 폴백
    { ItemSeq: 4, WHSeq: 0 }, // skip (SP 게이트 A.WHSeq<>0과 동일 의미)
    { ItemSeq: 5 }, // WHSeq 부재 → skip
  ];
  const snapshot = JSON.stringify(itemRows);
  const rows = buildInvoiceWHEmpCheckRows(itemRows, { EmpSeq: 1547 });
  assert.deepEqual(rows, [
    { WorkingTag: 'A', WHSeq: 12, EmpSeq: 900 },
    { WorkingTag: 'A', WHSeq: 34, EmpSeq: 1547 },
  ]);
  assert.equal(JSON.stringify(itemRows), snapshot, 'itemRows 불변(fresh 객체)');
});

test('buildInvoiceWHEmpCheckRows — 유효 WHSeq 0건이면 빈 배열(ord8 skip 근거)', () => {
  assert.deepEqual(buildInvoiceWHEmpCheckRows([{ WHSeq: 0 }, {}], { EmpSeq: 1 }), []);
  assert.deepEqual(buildInvoiceWHEmpCheckRows([], { EmpSeq: 1 }), []);
  assert.deepEqual(buildInvoiceWHEmpCheckRows(undefined, undefined), []);
});

// ---------------------------------------------------------------------------
// SCM WR2 Task 2 — `_runChain` 스텝별 serviceSeq override + WR(2002609) 저장/Cut 체인 정의.
// 계약 원장: docs/scm-web/probes/wr_save_contract.md §2-A(SAVE-PRIMARY)/§2-C(CUT-WR).
// 실행기(브리지 배선)는 후속 태스크 범위 — 여기서는 체인 메타데이터(_runChain 재사용) + 게이트만 검증.
// ---------------------------------------------------------------------------

test('_runChain — step.serviceSeq override는 해당 스텝에만 적용, 미지정 스텝은 cfg.serviceSeq(체인 기본값) 폴백 (브리프 ①⑤)', async () => {
  process.env.BUYREQ_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  // execWriteChainCfg를 통해 _runChain에 커스텀 체인을 주입 — override 스텝 1개 + 미지정 스텝 1개를 섞어
  // additive 동작(다른 스텝/체인에 영향 없음)을 직접 증명한다. SP명은 임의(whitelist는 chainsCfg에서 파생).
  const customChains = {
    mixed: {
      serviceSeq: 9999, // 체인 기본값 — override 없는 스텝의 폴백 대상
      pgmSeq: 1,
      steps: [
        { sp: 'FakeStepWithOverride', input: 'original', serviceSeq: 1111 }, // override 사용
        { sp: 'FakeStepNoOverride', input: 'previous' }, // override 없음 → cfg.serviceSeq(9999) 폴백
      ],
    },
  };
  driver.state.queue.push(
    { recordset: [{ Status: 0, OrderSeq: 1 }] },
    { recordset: [{ Status: 0, OrderSeq: 1 }] },
  );
  try {
    const result = await execWriteChainCfg({}, customChains, 'mixed', [{ OrderSeq: 1 }], 1);
    assert.equal(result.ok, true);
    assert.equal(driver.state.calls.length, 2);
    assert.equal(driver.state.calls[0].sp, 'FakeStepWithOverride');
    assert.equal(driver.state.calls[0].serviceSeq, 1111, '스텝1은 step.serviceSeq override(1111) 사용');
    assert.equal(driver.state.calls[1].sp, 'FakeStepNoOverride');
    assert.equal(driver.state.calls[1].serviceSeq, 9999, '스텝2는 override 없음 → cfg.serviceSeq(9999) 폴백');
  } finally {
    driver.restore();
    delete process.env.BUYREQ_WRITE_ENABLED;
  }
});

test('회귀 — 기존 MRP/BUYREQ 체인은 step.serviceSeq를 새로 갖지 않음(전 스텝 cfg.serviceSeq 폴백 그대로, 무회귀)', () => {
  for (const chain of Object.values(MRP_WRITE_CHAINS)) {
    for (const s of chain) {
      assert.ok(!('serviceSeq' in s), `MRP 스텝 ${s.sp}에 serviceSeq가 새로 생기면 안 됨(무회귀)`);
    }
  }
  for (const c of Object.values(BUYREQ_WRITE_CHAINS)) {
    for (const s of c.steps) {
      assert.ok(!('serviceSeq' in s), `BUYREQ 스텝 ${s.sp}에 serviceSeq가 새로 생기면 안 됨(무회귀)`);
    }
  }
});

test('WR_WRITE_CHAINS.save — SAVE-PRIMARY(svc2000447.m1) §2-A 10 SP-CALL 스텝, 순서·serviceSeq 리터럴 일치 (브리프 ①)', () => {
  assert.equal(WR_PGM_SEQ, 2002609);
  const expected = [
    { sp: '_SCOMCloseItemCheck', serviceSeq: 2639 },
    { sp: '_SPDSFCWorkReportCheck', serviceSeq: 2909 },
    { sp: '_SLGLotNoMasterCheck', serviceSeq: 4422 },
    { sp: '_SLGLotNoMasterSave', serviceSeq: 4422 },
    { sp: '_SPDSFCWorkReportSave', serviceSeq: 2909 },
    { sp: '_SLGLotNoMasterCheck', serviceSeq: 4422 },
    { sp: '_SLGLotNoMasterSave', serviceSeq: 4422 },
    { sp: '_SPDSFCWorkReportMatOutSave', serviceSeq: 2909 },
    { sp: '_SCOMSourceDailySave', serviceSeq: 3181 },
    { sp: '_SLGInOutDailyBatch', serviceSeq: 2619 },
  ];
  assert.deepStrictEqual(
    WR_WRITE_CHAINS.save.map((s) => ({ sp: s.sp, serviceSeq: s.serviceSeq })),
    expected,
    '§2-A 표 OrderSeq 3,4,6,7,8,10,11,13,14,16 순서와 정확 일치해야 함(Lot 1/2회차 중복 포함)',
  );
  // 1스텝만 original, 이후 전 스텝 previous (§4 채번 전파 근거 — 상단 주석)
  assert.equal(WR_WRITE_CHAINS.save[0].input, 'original');
  for (const s of WR_WRITE_CHAINS.save.slice(1)) assert.equal(s.input, 'previous', `${s.sp} input=previous`);
});

test('WR_WRITE_CHAINS.cut — CUT-WR(svc2894.m2) §2-C 12 SP-CALL 스텝, 순서·serviceSeq 리터럴 일치 (브리프 ②)', () => {
  const expected = [
    { sp: '_SCOMGetCloseTypeQuery', serviceSeq: 4960 },
    { sp: '_SCOMCloseCheck', serviceSeq: 2639 },
    { sp: '_SCOMCloseItemCheck', serviceSeq: 2639 },
    { sp: '_SPDSFCWorkReportCheck', serviceSeq: 2909 },
    { sp: '_SLGLotNoMasterCheck', serviceSeq: 4422 },
    { sp: '_SLGLotNoMasterSave', serviceSeq: 4422 },
    { sp: '_SPDSFCWorkReportSave', serviceSeq: 2909 },
    { sp: '_SLGLotNoMasterCheck', serviceSeq: 4422 },
    { sp: '_SLGLotNoMasterSave', serviceSeq: 4422 },
    { sp: '_SPDSFCWorkReportMatOutSave', serviceSeq: 2909 },
    { sp: '_SCOMSourceDailySave', serviceSeq: 3181 },
    { sp: '_SLGInOutDailyBatch', serviceSeq: 2619 },
  ];
  assert.deepStrictEqual(
    WR_WRITE_CHAINS.cut.map((s) => ({ sp: s.sp, serviceSeq: s.serviceSeq })),
    expected,
    '§2-C 표 OrderSeq 1,3,5,6,8,9,10,12,13,15,16,18 순서와 정확 일치해야 함(Lot 1/2회차 중복 포함)',
  );
  assert.equal(WR_WRITE_CHAINS.cut[0].input, 'original');
  for (const s of WR_WRITE_CHAINS.cut.slice(1)) assert.equal(s.input, 'previous', `${s.sp} input=previous`);
});

test('WR_WRITE_SP_WHITELIST — 유니크 10종 (save 8종 + cut 전용 2종: GetCloseTypeQuery/CloseCheck)', () => {
  assert.equal(WR_WRITE_SP_WHITELIST.size, 10);
  for (const sp of [
    '_SCOMCloseItemCheck', '_SPDSFCWorkReportCheck', '_SLGLotNoMasterCheck', '_SLGLotNoMasterSave',
    '_SPDSFCWorkReportSave', '_SPDSFCWorkReportMatOutSave', '_SCOMSourceDailySave', '_SLGInOutDailyBatch',
    '_SCOMGetCloseTypeQuery', '_SCOMCloseCheck',
  ]) {
    assert.ok(WR_WRITE_SP_WHITELIST.has(sp), `whitelist에 ${sp} 포함`);
  }
});

test('isWrWriteEnabled — 이중 게이트: 상수 AND env(정확히 "true")일 때만 개방(Task6 — 코덱스 감사 반영)', () => {
  // 통제 1건 중단(2026-07-24)으로 재차단 — flip은 이 테스트를 함께 갱신하는 리뷰 커밋으로만 가능.
  assert.equal(WR_CONTROL_VERIFIED, false, '통제 미완(수불 갭·원복 잔존) — 재개 시 리뷰 커밋으로 flip');
  delete process.env.SCM_WR_WRITE_ENABLED;
  assert.equal(isWrWriteEnabled(), false, '미설정 → false');
  process.env.SCM_WR_WRITE_ENABLED = 'true';
  assert.equal(isWrWriteEnabled(), false, 'env가 "true"여도 상수 false면 차단 — env 단독 개방 불가');
  delete process.env.SCM_WR_WRITE_ENABLED;
});

test('execWrWriteChain — 게이트 OFF 시 즉시 throw, pool 미접근(DB 미접촉 증명, 브리프 ④)', async () => {
  delete process.env.SCM_WR_WRITE_ENABLED;
  // pool에 접근하면(어떤 프로퍼티든) 즉시 실패하는 mock — 게이트가 pool 접근보다 먼저 차단됨을 직접 증명.
  const poisonedPool = new Proxy({}, {
    get(_target, prop) {
      throw new Error(`게이트 통과 없이 pool.${String(prop)} 접근 시도됨 — 게이트가 먼저 차단해야 함`);
    },
  });
  await assert.rejects(
    () => execWrWriteChain(poisonedPool, 'save', [{ WorkReportSeq: 1, WorkingTag: 'A' }], 1),
    /SCM_WR_WRITE_ENABLED/,
  );
  await assert.rejects(
    () => execWrWriteChain(poisonedPool, 'cut', [{ WorkReportSeq: 1, WorkingTag: 'D' }], 1),
    /SCM_WR_WRITE_ENABLED/,
  );
});

test('execWrWriteChain — 게이트 off면 request.execute 호출 전에 차단(SCM_WR_WRITE_ENABLED, 기존 패턴 재사용)', async () => {
  delete process.env.SCM_WR_WRITE_ENABLED;
  const driver = installFakeSqlDriver();
  try {
    await assert.rejects(
      () => execWrWriteChain({}, 'save', [{ WorkReportSeq: 1 }], 1),
      /SCM_WR_WRITE_ENABLED/,
    );
    assert.equal(driver.state.calls.length, 0, '게이트 차단 시 request.execute가 호출되면 안 됨');
    assert.equal(driver.state.txInstances.length, 0, '게이트 차단 시 Transaction도 생성되면 안 됨');
  } finally {
    driver.restore();
  }
});

test('execWrWriteChain — 알 수 없는 체인키 throw', async () => {
  // Task6(WR_CONTROL_VERIFIED) — env만으로는 게이트가 열리지 않으므로, 게이트 이후 로직(체인키 검증)을
  // 검증하려면 gateFn 오버라이드가 필요(execWriteChainCfg의 기존 gateFn 관례 재사용, save.js는 미사용).
  await assert.rejects(
    () => execWrWriteChain({}, 'nope', [{}], 1, { gateFn: () => true }),
    /알 수 없는 쓰기 액션/,
  );
});

test('execWrWriteChain(save) — 10스텝 순서 실행 + commit, 스텝별 ServiceSeq 바인딩이 WR_WRITE_CHAINS.save와 일치, 스칼라 WorkingTag=""', async () => {
  // Task6 — env 단독으로는 게이트가 열리지 않아 gateFn 오버라이드로 게이트 이후 오케스트레이션만 검증.
  const driver = installFakeSqlDriver();
  for (let i = 0; i < WR_WRITE_CHAINS.save.length; i += 1) {
    driver.state.queue.push({ recordset: [{ Status: 0, WorkReportSeq: 500 }] });
  }
  try {
    const result = await execWrWriteChain({}, 'save', [{ WorkingTag: 'A', WorkReportSeq: 0 }], 7, { gateFn: () => true });
    assert.equal(result.ok, true);
    assert.equal(driver.state.calls.length, 10, '10 SP 전부 실행');
    assert.deepEqual(driver.state.calls.map((c) => c.sp), WR_WRITE_CHAINS.save.map((s) => s.sp));
    for (let i = 0; i < driver.state.calls.length; i += 1) {
      assert.equal(driver.state.calls[i].serviceSeq, WR_WRITE_CHAINS.save[i].serviceSeq,
        `스텝${i}(${driver.state.calls[i].sp}) ServiceSeq 바인딩이 체인 정의와 일치해야 함`);
      assert.equal(driver.state.calls[i].pgmSeq, WR_PGM_SEQ);
      assert.equal(driver.state.calls[i].workingTag, '', 'save 체인은 스칼라 WorkingTag=""(§7 판정)');
    }
    const tx = driver.state.txInstances[0];
    assert.equal(tx.committed, true);
    assert.equal(tx.rolledBack, false);
  } finally {
    driver.restore();
  }
});

test('execWrWriteChain(cut) — 12스텝 순서 실행 + commit, 스텝별 ServiceSeq 바인딩이 WR_WRITE_CHAINS.cut과 일치, 스칼라 WorkingTag="D"(§7 예외3/4)', async () => {
  // Task6 — env 단독으로는 게이트가 열리지 않아 gateFn 오버라이드로 게이트 이후 오케스트레이션만 검증.
  const driver = installFakeSqlDriver();
  for (let i = 0; i < WR_WRITE_CHAINS.cut.length; i += 1) {
    driver.state.queue.push({ recordset: [{ Status: 0, WorkReportSeq: 500 }] });
  }
  try {
    const result = await execWrWriteChain({}, 'cut', [{ WorkingTag: 'D', WorkReportSeq: 500 }], 7, { gateFn: () => true });
    assert.equal(result.ok, true);
    assert.equal(driver.state.calls.length, 12, '12 SP 전부 실행');
    assert.deepEqual(driver.state.calls.map((c) => c.sp), WR_WRITE_CHAINS.cut.map((s) => s.sp));
    for (let i = 0; i < driver.state.calls.length; i += 1) {
      assert.equal(driver.state.calls[i].serviceSeq, WR_WRITE_CHAINS.cut[i].serviceSeq,
        `스텝${i}(${driver.state.calls[i].sp}) ServiceSeq 바인딩이 체인 정의와 일치해야 함`);
      assert.equal(driver.state.calls[i].pgmSeq, WR_PGM_SEQ);
      assert.equal(driver.state.calls[i].workingTag, 'D',
        'cut 체인은 스칼라 WorkingTag="D"(_SCOMSourceDailySave/_SLGInOutDailyBatch 삭제분기 게이트, §7)');
    }
    const tx = driver.state.txInstances[0];
    assert.equal(tx.committed, true);
    assert.equal(tx.rolledBack, false);
  } finally {
    driver.restore();
  }
});

test('execWrWriteChain(save) — 중간 스텝(_SPDSFCWorkReportSave) Status≠0 → rollback, 후속 미실행, ok:false', async () => {
  // Task6 — env 단독으로는 게이트가 열리지 않아 gateFn 오버라이드로 게이트 이후 오케스트레이션만 검증.
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [{ Status: 0 }] }, // _SCOMCloseItemCheck
    { recordset: [{ Status: 0 }] }, // _SPDSFCWorkReportCheck
    { recordset: [{ Status: 0 }] }, // _SLGLotNoMasterCheck(1)
    { recordset: [{ Status: 0 }] }, // _SLGLotNoMasterSave(1)
    { recordset: [{ Status: 8001, Result: '실적 저장 거부' }] }, // _SPDSFCWorkReportSave 실패
  );
  try {
    const result = await execWrWriteChain({}, 'save', [{ WorkingTag: 'A' }], 7, { gateFn: () => true });
    assert.equal(result.ok, false);
    assert.equal(result.rows[0].Result, '실적 저장 거부');
    assert.equal(driver.state.calls.length, 5, '실패 스텝까지만 실행(후속 5 SP 미실행)');
    assert.equal(driver.state.calls.at(-1).sp, '_SPDSFCWorkReportSave');
    const tx = driver.state.txInstances[0];
    assert.equal(tx.rolledBack, true);
    assert.equal(tx.committed, false);
  } finally {
    driver.restore();
  }
});

// ===========================================================================
// SCM WR2 Task 3b — buildStepEnvelope / execWrSaveChain (전용 실행기, 제네릭 _runChain 대체)
// wr_save_contract.md §3-1 계약표를 스텝별 허용키 집합으로 재현해 "비계약 키 0" 하드닝을 유닛으로 증명.
// ===========================================================================

// CommonHeader 9필드(wr_save_contract.md §3-1) — 전 계약 공통, "비계약 키" 판정에서 항상 허용.
const WR_COMMON_HEADER_KEYS = new Set([
  'WorkingTag', 'IDX_NO', 'DataSeq', 'Selected', 'MessageType', 'Status', 'Result', 'ROW_IDX', 'IsChangedMst',
]);

// 스텝별 선언 계약 키(wr_save_contract.md §3-1/§3-2/§9 원문 그대로, 타입 주석 제거) — SP별 공유 계약은
// 여러 스텝이 같은 Set을 참조한다(2909.DataBlock1은 Check/Save/MatOutSave 3스텝 공용).
const WR_CONTRACT_KEYS = {
  '2639.DataBlock2': new Set([
    'ItemSeq', 'Date', 'ServiceSeq', 'MethodSeq', 'UnitSeq', 'DtlUnitSeq', 'RptUnit', 'DeptSeq', 'SlipUnit',
    'DateYM', 'BizUnit', 'FactUnit', 'AccUnit', 'BizUnitOld', 'DateOld', 'DeptSeqOld', 'FactUnitOld',
    'DateYMOld', 'ItemSeqOld',
  ]),
  '2909.DataBlock1': new Set([
    'WorkReportSeq', 'WorkOrderNo', 'FactUnit', 'WorkDate', 'DeptSeq', 'WorkOrderSeq', 'WorkCenterSeq',
    'GoodItemSeq', 'ProcRev', 'AssyItemSeq', 'ProcSeq', 'ProdUnitSeq', 'ProdQty', 'OKQty', 'BadQty',
    'StdUnitProdQty', 'StdUnitOKQty', 'StdUnitBadQty', 'WorkStartTime', 'WorkEndTime', 'WorkHour', 'ProcHour',
    'WorkerQty', 'WorkType', 'ChainGoodsSeq', 'RealLotNo', 'SerialNoFrom', 'EmpSeq',
    'WorkCondition1', 'WorkCondition2', 'WorkCondition3', 'WorkCondition4', 'WorkCondition5', 'WorkCondition6',
    'DeptName', 'GoodItemName', 'GoodItemNo', 'GoodItemSpec', 'AssyItemName', 'AssyItemNo', 'AssyItemSpec',
    'ProcName', 'ProdUnitName', 'EmpName', 'WorkCenterName', 'OrderQty', 'ProgressQty', 'WorkDateTo',
    'WorkOrderSerl', 'ProcRevName', 'Remark', 'IsProcQC', 'IsLastProc', 'IsPjt', 'PJTSeq', 'WBSSeq',
    'PJTName', 'PJTNo', 'WBSName', 'IsMatInput', 'ChainGoodsName', 'ChainGoodsNo', 'SubEtcInSeq',
    'OutCustName', 'WorkTimeGroup', 'ItemBomRevName', 'IsGoodIn', 'QCSeq', 'QCNo',
    'WorkCenterNameQry', 'WorkCenterSeqQry', 'ProdPlanNo', 'SMIsMatInput',
    'PreProcName', 'PreAssyName', 'PreAssyNo', 'PreAssySpec', 'PreAssySeq', 'PreAssyQty', 'PreLotNo', 'PreUnitSeq',
    'CCtrSeq', 'CCtrName', 'PreProdWRSeq', 'CustSeq', 'PoNo', 'SpecName', 'SpecValue', 'LastUserName',
    'GoodItemSClassName', 'GoodItemSClass', 'SerialNoTo', 'OutCustSeq', 'SumDiv', 'FactUnitName', 'WorkTypeName',
    'GoodInSeq', 'PrevProcNo', 'PrevOKQty', 'ReOrderQty', 'LossCostQty', 'DisuseQty',
    'ReOrderStdQty', 'LossCostStdQty', 'DisuseStdQty', 'SampleQty', 'StdSampleQty', 'SampleUnitSeq',
    'LastDateTime', 'OldOKQty', 'CustName', 'OldStdUnitOKQty', 'ProdPlanRemark', 'ProcNo',
    'WorkTimeGroupName', 'WorkCondition1Value', 'WorkCondition2Value', 'WorkCondition3Value',
  ]),
  '4422.DataBlock1': new Set([
    'CreateDateFr', 'CreateDateTo', 'ValiDateFr', 'ValiDateTo', 'LotNo', 'ItemName', 'ItemNo', 'ItemSpec',
    'ItemSeq', 'SourceLotNo', 'UnitName', 'UnitSeq', 'Qty', 'CreateDate', 'CreateTime', 'ValiDate', 'ValidTime',
    'RegDate', 'RegUserName', 'RegUserSeq', 'CustName', 'CustSeq', 'Remark',
    'OriLotNo', 'OriItemName', 'OriItemNo', 'OriItemSpec', 'OriItemSeq', 'LotNoOLD', 'ItemSeqOLD',
    'IsExceptEmptyLotNo', 'LastUserSeq', 'LastDateTime', 'SupplyName', 'InDate', 'MakerName', 'StoreCond',
    'InNo', 'VesselNo', 'ProdDate', 'ItemEngName', 'ValiDat', 'SupplyCustSeq', 'LotSeq', 'BarCode',
    'PgmSeqModifying', 'PgmNameModifying', 'notWildLotNo', 'IsProductItem', 'IsDelete', 'CreateDate2',
    'ExamSerl', 'ExamNo', 'IsLast',
    'ASSAY', 'WATER', 'LOD', 'R_SOLVENT', 'ETHANOL',
    'OTHER1', 'OTHER2', 'OTHER3', 'OTHER4', 'OTHER5', 'OTHER6', 'OTHER7', 'OTHER8', 'OTHER9', 'OTHER10',
    'TestResultDate', 'CustValiDate', 'UMStorageCond', 'UMStorageCondName',
    'Dummy1', 'Dummy2', 'Dummy3', 'Dummy4', 'Dummy5', 'Dummy6', 'Dummy7', 'Dummy8', 'Dummy9', 'Dummy10',
    'RegDateFr', 'RegDateTo',
  ]),
  '3181.DataBlock1': new Set([
    'FromPgmSeq', 'FromTableSeq', 'FromSeq', 'FromSerl', 'FromSubSerl', 'ToPgmSeq', 'ToTableSeq', 'ToSeq',
    'ToSerl', 'ToSubSerl', 'FromQty', 'FromSTDQty', 'FromAmt', 'FromVAT', 'ToQty', 'ToSTDQty', 'ToPrice',
    'ToAmt', 'ToVAT', 'DomAmt', 'DomVAT', 'PrevFromTableSeq',
  ]),
  '2619.DataBlock1': new Set([
    'InOutSeq', 'BizUnit', 'InOutNo', 'FactUnit', 'ReqBizUnit', 'DeptSeq', 'EmpSeq', 'InOutDate', 'WCSeq',
    'ProcSeq', 'CustSeq', 'OutWHSeq', 'InWHSeq', 'DVPlaceSeq', 'IsTrans', 'IsCompleted', 'CompleteDeptSeq',
    'CompleteEmpSeq', 'CompleteDate', 'InOutType', 'InOutDetailType', 'Remark', 'Memo', 'BizUnitName',
    'FactUnitName', 'ReqBizUnitName', 'DeptName', 'EmpName', 'WCName', 'ProcName', 'CustName', 'OutWHName',
    'InWHName', 'DVPlaceName', 'CompleteDeptName', 'CompleteEmpName', 'IsInTrans', 'UseDeptSeq', 'UseDeptName',
    'PJTName', 'PJTNo', 'PJTSeq', 'FileSeq', 'ReqSeq',
  ]),
};

// SP명 → 계약키 (wr_save_contract.md §2-A/§3-1 대응 — save 체인 8종 SP 전량)
const WR_SP_CONTRACT = {
  _SCOMCloseItemCheck: '2639.DataBlock2',
  _SPDSFCWorkReportCheck: '2909.DataBlock1',
  _SPDSFCWorkReportSave: '2909.DataBlock1',
  _SPDSFCWorkReportMatOutSave: '2909.DataBlock1',
  _SLGLotNoMasterCheck: '4422.DataBlock1',
  _SLGLotNoMasterSave: '4422.DataBlock1',
  _SCOMSourceDailySave: '3181.DataBlock1',
  _SLGInOutDailyBatch: '2619.DataBlock1',
};

function assertOnlyContractKeys(sp, row) {
  const contractKeys = WR_CONTRACT_KEYS[WR_SP_CONTRACT[sp]];
  assert.ok(contractKeys, `${sp}의 계약이 테스트 참조표에 있어야 함`);
  for (const key of Object.keys(row)) {
    const allowed = WR_COMMON_HEADER_KEYS.has(key) || contractKeys.has(key);
    assert.ok(allowed, `${sp} 봉투 필드 '${key}'가 계약(§3)에도 CommonHeader에도 없음(비계약 키)`);
  }
}

// AssyItemSeq/ProdUnitSeq/ProcRev: 리뷰 Important #1 — GoodItemSeq/ProcSeq와 동일 패턴으로 buildSaveRows가
// ownerRow에서 채워 넘기는 필드(osp_orders_equiv.md §2 실출력 82컬럼에 실존, wr_save_contract.md §3-2
// 2909.DataBlock1 계약에도 존재).
// Task 5(wr_field_sourcing.md §1) — buildSaveRows가 실제로 채워 넘기는 20필드 전량을 픽스처에 반영
// (ownerRow-소스 7필드 + WorkCondition1-6 + 파생 StdUnit*Qty 3필드 + 리터럴 WorkerQty).
// Task 6b(코덱스 감사 갭 fix) — WorkHour/ProcHour/SerialNoFrom도 buildSaveRows가 이제 채워 넘긴다
// (wr_field_sourcing.md §1-4 BLOCKED 해소, 서비스 계약 필수 입력필드) — 픽스처에 반영.
const WR_SAVE_INITIAL_ROW = Object.freeze({
  WorkOrderSeq: 1358555, WorkOrderSerl: 1, FactUnit: 4, DeptSeq: 10, WorkCenterSeq: 20, CustSeq: 73253,
  GoodItemSeq: 335826, ProcSeq: 257, AssyItemSeq: 335827, ProdUnitSeq: 1, ProcRev: '00', EmpSeq: 501,
  WorkStartTime: '0900', WorkEndTime: '1800', WorkType: 6041001, ChainGoodsSeq: 0,
  IsProcQC: '0', IsLastProc: '1', IsPjt: '0',
  WorkCondition1: 'C1', WorkCondition2: 'C2', WorkCondition3: 'C3',
  WorkCondition4: 1, WorkCondition5: 2, WorkCondition6: 3,
  StdUnitOKQty: 10, StdUnitBadQty: 0, StdUnitProdQty: 10, WorkerQty: 0,
  WorkDate: '20260722', OKQty: 10, BadQty: 0, ProdQty: 10, RealLotNo: 'LOT-1', Remark: '비고',
  WorkingTag: 'A', CheckServiceSeq: 2000447, IsDelete: '0', IsProductItem: '1',
  WorkHour: 8, ProcHour: 0, SerialNoFrom: '1042',
});

test('buildStepEnvelope — WR_WRITE_CHAINS.save 8종 SP 전량: 반환 필드가 계약(§3)+CommonHeader 키만 포함(비계약 키 0)', () => {
  let lotCheckCount = 0;
  for (const step of WR_WRITE_CHAINS.save) {
    let lotRound;
    if (step.sp === '_SLGLotNoMasterCheck') { lotCheckCount += 1; lotRound = lotCheckCount; }
    else if (step.sp === '_SLGLotNoMasterSave') lotRound = lotCheckCount;
    const needsSeq = ['_SPDSFCWorkReportSave', '_SPDSFCWorkReportMatOutSave', '_SCOMSourceDailySave', '_SLGInOutDailyBatch'];
    const ctx = { initialRow: WR_SAVE_INITIAL_ROW, workReportSeq: needsSeq.includes(step.sp) ? 472999 : null, lotRound };
    const rows = buildStepEnvelope(step, ctx);
    assert.ok(Array.isArray(rows) && rows.length >= 1, `${step.sp} 봉투는 1행 이상이어야 함`);
    for (const row of rows) assertOnlyContractKeys(step.sp, row);
  }
});

// Task 6b(코덱스 감사 갭 fix) — WorkHour/ProcHour/SerialNoFrom은 buildSaveRows가 이제 initialRow에
// 채워 넘긴다(2909.DataBlock1 계약 실재 필드, wr_save_contract.md §3-2). _wrHeaderFields가 이를
// 옮기지 않으면 게이트가 열려도 이 3필드는 여전히 SP에 실리지 않아 NOT NULL 위반 — Check/Save/
// MatOutSave 3스텝(_wrHeaderFields 공유) 전량에 실려야 한다(red-green).

test('execWrSaveChain — 스텝별 XML 블록명이 계약과 일치(통제 1건 검출 결함 회귀 가드: CloseItemCheck=DataBlock2, WorkReportCheck=DataBlock1)', async () => {
  const driver = installFakeSqlDriver();
  for (const step of WR_WRITE_CHAINS.save) {
    driver.state.queue.push({ recordset: [{ Status: 0, WorkReportSeq: 999001 }] });
  }
  try {
    const result = await execWrSaveChain({}, WR_SAVE_INITIAL_ROW, 7, { gateFn: () => true });
    assert.equal(result.ok, true);
    const bySp = (sp) => driver.state.calls.find((c) => c.sp === sp);
    const close = bySp('_SCOMCloseItemCheck').xmlDocument;
    const check = bySp('_SPDSFCWorkReportCheck').xmlDocument;
    assert.ok(close.includes('<DataBlock2>') && !close.includes('<DataBlock1>'), 'CloseItemCheck는 DataBlock2');
    assert.ok(check.includes('<DataBlock1>') && !check.includes('<DataBlock2>'), 'WorkReportCheck는 DataBlock1(통제 실측: DataBlock2로 보내면 temp 0행)');
    assert.ok(bySp('_SLGInOutDailyBatch').xmlDocument.includes('<DataBlock1>'), 'InOutDailyBatch는 DataBlock1');
  } finally {
    driver.restore();
  }
});

test('buildStepEnvelope — _wrHeaderFields 공유 3스텝(Check/Save/MatOutSave)에 WorkHour/ProcHour/SerialNoFrom이 initialRow에서 그대로 실린다(Task6b)', () => {
  const checkStep = WR_WRITE_CHAINS.save.find((s) => s.sp === '_SPDSFCWorkReportCheck');
  const saveStep = WR_WRITE_CHAINS.save.find((s) => s.sp === '_SPDSFCWorkReportSave');
  const matOutStep = WR_WRITE_CHAINS.save.find((s) => s.sp === '_SPDSFCWorkReportMatOutSave');

  const checkRow = buildStepEnvelope(checkStep, { initialRow: WR_SAVE_INITIAL_ROW, workReportSeq: null })[0];
  const saveRow = buildStepEnvelope(saveStep, { initialRow: WR_SAVE_INITIAL_ROW, workReportSeq: 472999 })[0];
  const matOutRow = buildStepEnvelope(matOutStep, { initialRow: WR_SAVE_INITIAL_ROW, workReportSeq: 472999 })[0];

  for (const row of [checkRow, saveRow, matOutRow]) {
    assert.strictEqual(row.WorkHour, 8);
    assert.strictEqual(row.ProcHour, 0);
    assert.strictEqual(row.SerialNoFrom, '1042');
  }
});

test('buildStepEnvelope — (a) _SLGInOutDailyBatch: InOutType="130" 고정(§2-A ord15 Lua 재현), BizUnit=0(Task5 probe5 확정), WorkReportSeq 미회수면 throw', () => {
  const step = WR_WRITE_CHAINS.save.find((s) => s.sp === '_SLGInOutDailyBatch');
  const rows = buildStepEnvelope(step, { initialRow: WR_SAVE_INITIAL_ROW, workReportSeq: 472999 });
  assert.strictEqual(rows[0].InOutType, '130');
  // Task 5(wr_field_sourcing.md §2) — .206 실측: InOutType=130(생산입고) 행은 시스템 전체 505,461/
  // 505,461건이 BizUnit=0(FactUnit/WorkCenter 무관 100% 일치). _TDABizUnit에 BizUnit=0 등록 자체가
  // 없어(정식 사업단위 코드 아님) "해당없음" 센티널로 확정 — probe5 BLOCKED 해소.
  assert.strictEqual(rows[0].BizUnit, 0, 'Task5 probe5 — InOutType=130 전량(.206 505,461건) BizUnit=0');
  assertOnlyContractKeys('_SLGInOutDailyBatch', rows[0]);
  assert.throws(
    () => buildStepEnvelope(step, { initialRow: WR_SAVE_INITIAL_ROW, workReportSeq: null }),
    /WorkReportSeq/,
    'WorkReportSeq 미회수 상태로 InOutDailyBatch 도달 시 throw',
  );
});

test('buildStepEnvelope — (b) Lot(4422) 1/2회차: IsDelete 0→1 전환(§2-A ord9 Lua 재현), IsProductItem=1, 계약 키만 포함', () => {
  const checkStep = WR_WRITE_CHAINS.save.find((s) => s.sp === '_SLGLotNoMasterCheck');
  const saveStep = WR_WRITE_CHAINS.save.find((s) => s.sp === '_SLGLotNoMasterSave');
  const round1 = buildStepEnvelope(checkStep, { initialRow: WR_SAVE_INITIAL_ROW, lotRound: 1 });
  const round2 = buildStepEnvelope(saveStep, { initialRow: WR_SAVE_INITIAL_ROW, lotRound: 2 });
  assert.strictEqual(round1[0].IsDelete, '0', '1회차는 원 IsDelete(0) 유지');
  assert.strictEqual(round2[0].IsDelete, '1', '2회차는 ord9 Lua SetDataColFill(IsDelete=1) 재현');
  assert.strictEqual(round1[0].IsProductItem, '1');
  assert.strictEqual(round2[0].IsProductItem, '1');
  assert.strictEqual(round1[0].ItemSeq, 335826, 'ItemSeq=GoodItemSeq(ord3와 동일 소스, T3b CRITICAL #1)');
  assertOnlyContractKeys('_SLGLotNoMasterCheck', round1[0]);
  assertOnlyContractKeys('_SLGLotNoMasterSave', round2[0]);
});

// Task 4 probe3 발견(스크립트 작성 중 자체 검증) — 물리 테이블은 `_TLGLotNoMaster`가 아니라
// `_TLGLotMaster`(오타 조회 시 OBJECT_ID가 NULL이 되어 "제약 없음"으로 오판할 뻔함). 실제로는
// UnitSeq NOT NULL이고 `_SLGLotNoMasterSave`의 WorkingTag='A' INSERT(L331-361)가 이를 ISNULL 보호
// 없이 그대로 사용한다. `_TPDSFCWorkReport.RealLotNo`로 `_TLGLotMaster.LotNo`를 역추적한 .206 실측
// 15건(불일치 0) 전량이 `WR.ProdUnitSeq == Lot.UnitSeq`였다 — initialRow.ProdUnitSeq를 그대로 옮긴다.
test('buildStepEnvelope — (f) Lot(4422) UnitSeq=ProdUnitSeq 채움(Task4 probe3 — .206 실측 15/15 일치, 미충전 시 NOT NULL 위반 위험)', () => {
  const checkStep = WR_WRITE_CHAINS.save.find((s) => s.sp === '_SLGLotNoMasterCheck');
  const rows = buildStepEnvelope(checkStep, { initialRow: WR_SAVE_INITIAL_ROW, lotRound: 1 });
  assert.strictEqual(rows[0].UnitSeq, 1, 'WR_SAVE_INITIAL_ROW.ProdUnitSeq=1');
  assertOnlyContractKeys('_SLGLotNoMasterCheck', rows[0]);
});

test('buildStepEnvelope — (c) _SCOMCloseItemCheck(ord3): ItemSeq=GoodItemSeq 소스, 계약 키만 포함', () => {
  const step = WR_WRITE_CHAINS.save.find((s) => s.sp === '_SCOMCloseItemCheck');
  const rows = buildStepEnvelope(step, { initialRow: WR_SAVE_INITIAL_ROW });
  assert.strictEqual(rows[0].ItemSeq, 335826);
  assertOnlyContractKeys('_SCOMCloseItemCheck', rows[0]);
});

// Task 4 probe 1 — .206 실측(_TComProgTable 메타 + _TComSourceDaily WHERE PgmSeq=2002609 GROUP BY
// From/ToTableSeq 2중 확증, 56,834행 전부 {FromTableSeq:5, ToTableSeq:6} 단일값) + _SCOMSourceDailySave
// 소스 직독(L274-283): FromTableSeq/ToTableSeq가 둘 다 0이면 "IF NOT EXISTS(...) OR (@ToTableSeq=0 OR
// @FromTableSeq=0) BEGIN ... RETURN END"으로 본문 진입 전에 조용히 리턴 — INSERT INTO _TCOMSourceDaily
// 자체가 실행되지 않는다(T3b concern #1이 우려한 "빈 필드로 no-op"이 실제로 확정됨). FromSeq/FromSerl은
// _TComProgTable.ProgTableSeq=5(_TPDSFCWorkOrder)의 ProgTableSeqColumn/SerlColumn=WorkOrderSeq/
// WorkOrderSerl 그대로.
test('buildStepEnvelope — (e) _SCOMSourceDailySave(ord14): FromTableSeq=5/ToTableSeq=6(.206 실측 상수)+FromSeq/FromSerl=WorkOrderSeq/Serl 채움(Task4 probe1 — 미충전 시 SP가 조용히 no-op)', () => {
  const step = WR_WRITE_CHAINS.save.find((s) => s.sp === '_SCOMSourceDailySave');
  const rows = buildStepEnvelope(step, { initialRow: WR_SAVE_INITIAL_ROW, workReportSeq: 472999 });
  assert.strictEqual(rows[0].FromTableSeq, 5, '_TPDSFCWorkOrder ProgTableSeq(.206 _TComProgTable 실측)');
  assert.strictEqual(rows[0].ToTableSeq, 6, '_TPDSFCWorkReport ProgTableSeq(.206 _TComProgTable 실측)');
  assert.strictEqual(rows[0].FromSeq, 1358555, 'WorkOrderSeq(_TComProgTable.ProgTableSeqColumn=WorkOrderSeq)');
  assert.strictEqual(rows[0].FromSerl, 1, 'WorkOrderSerl(_TComProgTable.ProgTableSerlColumn=WorkOrderSerl)');
  assert.strictEqual(rows[0].ToSeq, 472999, '기존 동작 무회귀 — 채번된 WorkReportSeq');
  assert.strictEqual(rows[0].ToQty, 10, '기존 동작 무회귀 — ProdQty(실측 .206 13건 BadQty>0 표본 대조로 OKQty 아님 확정)');
  assertOnlyContractKeys('_SCOMSourceDailySave', rows[0]);
});

test('buildStepEnvelope — 2909.DataBlock1 3스텝(Check/Save/MatOutSave)에 AssyItemSeq/ProdUnitSeq/ProcRev가 initialRow에서 전파(리뷰 Important #1)', () => {
  const checkRows = buildStepEnvelope(
    WR_WRITE_CHAINS.save.find((s) => s.sp === '_SPDSFCWorkReportCheck'),
    { initialRow: WR_SAVE_INITIAL_ROW },
  );
  const saveRows = buildStepEnvelope(
    WR_WRITE_CHAINS.save.find((s) => s.sp === '_SPDSFCWorkReportSave'),
    { initialRow: WR_SAVE_INITIAL_ROW, workReportSeq: 472999 },
  );
  const matOutRows = buildStepEnvelope(
    WR_WRITE_CHAINS.save.find((s) => s.sp === '_SPDSFCWorkReportMatOutSave'),
    { initialRow: WR_SAVE_INITIAL_ROW, workReportSeq: 472999 },
  );
  for (const rows of [checkRows, saveRows, matOutRows]) {
    assert.strictEqual(rows[0].AssyItemSeq, 335827);
    assert.strictEqual(rows[0].ProdUnitSeq, 1);
    assert.strictEqual(rows[0].ProcRev, '00');
  }
});

// Task 5(wr_field_sourcing.md §1) — probe3 BLOCKED-major 해소분: 2909.DataBlock1 헤더 20필드 중
// 17필드(ownerRow 8 + WorkCondition1-6 + StdUnit*Qty 3 + WorkerQty)를 _wrHeaderFields가 initialRow
// (=buildSaveRows 출력)에서 그대로 옮긴다. 남은 3필드(WorkHour/ProcHour/SerialNoFrom)는 이 테스트
// 작성 시점엔 BLOCKED였으나 Task 6(사용자 입력)+Task 6b(_wrHeaderFields 배선)로 이후 해소됐다 —
// 전용 검증은 별도 테스트('_wrHeaderFields 공유 3스텝... Task6b')를 참조.
test('buildStepEnvelope — 2909.DataBlock1 3스텝에 Task5 확정 17필드가 initialRow에서 전파(BLOCKED-major 부분 해소)', () => {
  const checkRows = buildStepEnvelope(
    WR_WRITE_CHAINS.save.find((s) => s.sp === '_SPDSFCWorkReportCheck'),
    { initialRow: WR_SAVE_INITIAL_ROW },
  );
  const saveRows = buildStepEnvelope(
    WR_WRITE_CHAINS.save.find((s) => s.sp === '_SPDSFCWorkReportSave'),
    { initialRow: WR_SAVE_INITIAL_ROW, workReportSeq: 472999 },
  );
  const matOutRows = buildStepEnvelope(
    WR_WRITE_CHAINS.save.find((s) => s.sp === '_SPDSFCWorkReportMatOutSave'),
    { initialRow: WR_SAVE_INITIAL_ROW, workReportSeq: 472999 },
  );
  for (const rows of [checkRows, saveRows, matOutRows]) {
    const r = rows[0];
    assert.strictEqual(r.WorkStartTime, '0900');
    assert.strictEqual(r.WorkEndTime, '1800');
    assert.strictEqual(r.WorkType, 6041001);
    assert.strictEqual(r.ChainGoodsSeq, 0);
    assert.strictEqual(r.IsProcQC, '0');
    assert.strictEqual(r.IsLastProc, '1');
    assert.strictEqual(r.IsPjt, '0');
    assert.strictEqual(r.WorkCondition1, 'C1');
    assert.strictEqual(r.WorkCondition2, 'C2');
    assert.strictEqual(r.WorkCondition3, 'C3');
    assert.strictEqual(r.WorkCondition4, 1);
    assert.strictEqual(r.WorkCondition5, 2);
    assert.strictEqual(r.WorkCondition6, 3);
    assert.strictEqual(r.StdUnitOKQty, 10);
    assert.strictEqual(r.StdUnitBadQty, 0);
    assert.strictEqual(r.StdUnitProdQty, 10);
    assert.strictEqual(r.WorkerQty, 0);
    assertOnlyContractKeys(
      rows === checkRows ? '_SPDSFCWorkReportCheck' : (rows === saveRows ? '_SPDSFCWorkReportSave' : '_SPDSFCWorkReportMatOutSave'),
      r,
    );
  }
});

test('buildStepEnvelope — (d) WorkReportSeq 미회수 상태에서 Save 스텝(_SPDSFCWorkReportSave) 도달 시 throw', () => {
  const step = WR_WRITE_CHAINS.save.find((s) => s.sp === '_SPDSFCWorkReportSave');
  assert.throws(
    () => buildStepEnvelope(step, { initialRow: WR_SAVE_INITIAL_ROW, workReportSeq: null }),
    /WorkReportSeq/,
  );
  assert.throws(
    () => buildStepEnvelope(step, { initialRow: WR_SAVE_INITIAL_ROW, workReportSeq: 0 }),
    /WorkReportSeq/,
  );
  const rows = buildStepEnvelope(step, { initialRow: WR_SAVE_INITIAL_ROW, workReportSeq: 472999 });
  assert.strictEqual(rows[0].WorkReportSeq, 472999);
});

test('buildStepEnvelope — _SPDSFCWorkReportCheck(ord4)는 WorkReportSeq를 입력에 싣지 않는다(§4 — 채번 전 미기재)', () => {
  const step = WR_WRITE_CHAINS.save.find((s) => s.sp === '_SPDSFCWorkReportCheck');
  const rows = buildStepEnvelope(step, { initialRow: WR_SAVE_INITIAL_ROW, workReportSeq: null });
  assert.ok(!('WorkReportSeq' in rows[0]), 'Check 스텝 입력엔 WorkReportSeq가 없어야 함(SP가 직접 채번)');
});

test('execWrSaveChain — 게이트 OFF 시 즉시 throw, pool 미접근(DB 미접촉 증명)', async () => {
  delete process.env.SCM_WR_WRITE_ENABLED;
  const poisonedPool = new Proxy({}, {
    get(_target, prop) {
      throw new Error(`게이트 통과 없이 pool.${String(prop)} 접근 시도됨`);
    },
  });
  await assert.rejects(
    () => execWrSaveChain(poisonedPool, WR_SAVE_INITIAL_ROW, 7),
    /SCM_WR_WRITE_ENABLED/,
  );
});

test('execWrSaveChain — 10스텝 전량 실행 + commit, WorkReportSeq 브리지가 Check echo에서 후속 스텝(Save/MatOutSave/SourceDailySave/InOutDailyBatch)으로 전파', async () => {
  // Task6 — env 단독으로는 게이트가 열리지 않아 gateFn 오버라이드로 게이트 이후 오케스트레이션만 검증.
  const driver = installFakeSqlDriver();
  const WORK_REPORT_SEQ = 472999;
  for (const step of WR_WRITE_CHAINS.save) {
    if (step.sp === '_SPDSFCWorkReportCheck') {
      driver.state.queue.push({ recordset: [{ Status: 0, WorkReportSeq: WORK_REPORT_SEQ }] });
    } else {
      driver.state.queue.push({ recordset: [{ Status: 0 }] });
    }
  }
  try {
    const result = await execWrSaveChain({}, WR_SAVE_INITIAL_ROW, 7, { gateFn: () => true });
    assert.equal(result.ok, true);
    assert.equal(result.workReportSeq, WORK_REPORT_SEQ);
    assert.equal(driver.state.calls.length, 10, '10 SP 전부 실행');
    assert.deepEqual(driver.state.calls.map((c) => c.sp), WR_WRITE_CHAINS.save.map((s) => s.sp));
    for (let i = 0; i < driver.state.calls.length; i += 1) {
      assert.equal(driver.state.calls[i].serviceSeq, WR_WRITE_CHAINS.save[i].serviceSeq,
        `스텝${i}(${driver.state.calls[i].sp}) ServiceSeq 바인딩이 WR_WRITE_CHAINS.save와 일치해야 함`);
      assert.equal(driver.state.calls[i].pgmSeq, WR_PGM_SEQ);
    }
    // Save/MatOutSave/SourceDailySave/InOutDailyBatch 4스텝의 xmlDocument에 채번된 WorkReportSeq가 실려야 함
    // (SourceDailySave는 ToSeq, InOutDailyBatch는 필드 자체가 계약에 없어 xml에는 없음 — WorkReportSeq
    //  literal 태그가 실리는 건 2909 계약 3스텝뿐. §3 계약 대조 그대로 검증한다.)
    const bySp = (sp) => driver.state.calls.find((c) => c.sp === sp);
    assert.ok(bySp('_SPDSFCWorkReportSave').xmlDocument.includes(`<WorkReportSeq>${WORK_REPORT_SEQ}</WorkReportSeq>`));
    assert.ok(bySp('_SPDSFCWorkReportMatOutSave').xmlDocument.includes(`<WorkReportSeq>${WORK_REPORT_SEQ}</WorkReportSeq>`));
    assert.ok(bySp('_SCOMSourceDailySave').xmlDocument.includes(`<ToSeq>${WORK_REPORT_SEQ}</ToSeq>`));
    assert.ok(!bySp('_SPDSFCWorkReportCheck').xmlDocument.includes('<WorkReportSeq>'), 'Check 입력엔 WorkReportSeq 없음(§4)');
    assert.ok(bySp('_SLGInOutDailyBatch').xmlDocument.includes('<InOutType>130</InOutType>'));
    // Task 6b(코덱스 감사 갭 fix) — WorkHour/ProcHour/SerialNoFrom도 _wrHeaderFields 공유 3스텝
    // (Check/Save/MatOutSave)의 실제 xmlDocument에 실려야 한다(§3-2 2909.DataBlock1 계약 실재 필드).
    for (const sp of ['_SPDSFCWorkReportCheck', '_SPDSFCWorkReportSave', '_SPDSFCWorkReportMatOutSave']) {
      const xml = bySp(sp).xmlDocument;
      assert.ok(xml.includes('<WorkHour>8</WorkHour>'), `${sp} xmlDocument에 WorkHour 누락: ${xml}`);
      assert.ok(xml.includes('<ProcHour>0</ProcHour>'), `${sp} xmlDocument에 ProcHour 누락: ${xml}`);
      assert.ok(xml.includes('<SerialNoFrom>1042</SerialNoFrom>'), `${sp} xmlDocument에 SerialNoFrom 누락: ${xml}`);
    }
    // Lot 1/2회차 IsDelete 전환도 실행기 레벨에서 재확인(단위테스트는 buildStepEnvelope 단독 검증, 여기선 배선 검증)
    const lotCalls = driver.state.calls.filter((c) => c.sp === '_SLGLotNoMasterCheck' || c.sp === '_SLGLotNoMasterSave');
    assert.equal(lotCalls.length, 4);
    assert.ok(lotCalls[0].xmlDocument.includes('<IsDelete>0</IsDelete>'), '1회차 Check');
    assert.ok(lotCalls[1].xmlDocument.includes('<IsDelete>0</IsDelete>'), '1회차 Save');
    assert.ok(lotCalls[2].xmlDocument.includes('<IsDelete>1</IsDelete>'), '2회차 Check');
    assert.ok(lotCalls[3].xmlDocument.includes('<IsDelete>1</IsDelete>'), '2회차 Save');
    const tx = driver.state.txInstances[0];
    assert.equal(tx.committed, true);
    assert.equal(tx.rolledBack, false);
  } finally {
    driver.restore();
  }
});

test('execWrSaveChain — _SPDSFCWorkReportCheck echo에 유효한 WorkReportSeq가 없으면 throw+rollback(브리지 무결성 가드)', async () => {
  // Task6 — env 단독으로는 게이트가 열리지 않아 gateFn 오버라이드로 게이트 이후 오케스트레이션만 검증.
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [{ Status: 0 }] }, // _SCOMCloseItemCheck
    { recordset: [{ Status: 0, WorkReportSeq: 0 }] }, // _SPDSFCWorkReportCheck — 채번 실패 표현
  );
  try {
    await assert.rejects(
      () => execWrSaveChain({}, WR_SAVE_INITIAL_ROW, 7, { gateFn: () => true }),
      /WorkReportSeq/,
    );
    assert.equal(driver.state.calls.length, 2, 'Check echo 이상 감지 즉시 중단 — 후속 8 SP 미실행');
    const tx = driver.state.txInstances[0];
    assert.equal(tx.rolledBack, true);
    assert.equal(tx.committed, false);
  } finally {
    driver.restore();
  }
});

test('execWrSaveChain — 중간 스텝(_SPDSFCWorkReportSave) Status≠0 → rollback, 후속 미실행, ok:false', async () => {
  // Task6 — env 단독으로는 게이트가 열리지 않아 gateFn 오버라이드로 게이트 이후 오케스트레이션만 검증.
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [{ Status: 0 }] }, // _SCOMCloseItemCheck
    { recordset: [{ Status: 0, WorkReportSeq: 472999 }] }, // _SPDSFCWorkReportCheck
    { recordset: [{ Status: 0 }] }, // _SLGLotNoMasterCheck(1)
    { recordset: [{ Status: 0 }] }, // _SLGLotNoMasterSave(1)
    { recordset: [{ Status: 8001, Result: '실적 저장 거부' }] }, // _SPDSFCWorkReportSave 실패
  );
  try {
    const result = await execWrSaveChain({}, WR_SAVE_INITIAL_ROW, 7, { gateFn: () => true });
    assert.equal(result.ok, false);
    assert.equal(result.rows[0].Result, '실적 저장 거부');
    assert.equal(driver.state.calls.length, 5, '실패 스텝까지만 실행(후속 5 SP 미실행)');
    const tx = driver.state.txInstances[0];
    assert.equal(tx.rolledBack, true);
    assert.equal(tx.committed, false);
  } finally {
    driver.restore();
  }
});

// ===========================================================================
// sl-parts-auto Phase 3 Task 3 — execInvoiceDelvCfmChain / buildDelvCfmStepRows
// (probe invoice_delvcfm_m7.md §1/§2/§3/§4, 2026-07-24 SP소스 재확인 근거)
// ===========================================================================

/** `_queryInvoiceForDelvCfm`의 `pool.request().input(...).query(...)` 체인만 모사하는 최소 fake pool
 *  — installFakeSqlDriver()의 sql.Transaction/sql.Request(tx용)와는 별개 경로(트랜잭션 밖의 평범한
 *  조회이므로 pool 자체에 request()가 있어야 한다). 첫 호출=헤더, 둘째 호출=라인, 이후는 빈 결과. */
function makeDelvCfmFakePool(headerRow, itemRows) {
  let callIndex = 0;
  return {
    request() {
      const idx = callIndex;
      callIndex += 1;
      return {
        input() { return this; },
        async query() {
          if (idx === 0) return { recordset: headerRow ? [headerRow] : [] };
          if (idx === 1) return { recordset: itemRows ?? [] };
          return { recordset: [] };
        },
      };
    },
  };
}

const DELVCFM_HEADER = Object.freeze({
  InvoiceSeq: 347307, BizUnit: 5, InvoiceDate: '20260724', DeptSeq: 838, SMSalesCrtKind: 8017002, IsDelvCfm: '0',
});
const DELVCFM_ITEMS = Object.freeze([{ ItemSeq: 111 }, { ItemSeq: 111 }, { ItemSeq: 222 }]);

/** execInvoiceDelvCfmChain은 execWrSaveChain류와 달리 opts.gateFn 오버라이드를 받지 않는다(브리프
 *  시그니처 그대로: pool/payload/userSeq 3-인자만) — 실게이트(SL_PARTS_AUTO_WRITE_DELV)를 테스트
 *  스코프에서 직접 켜고 finally에서 원복한다. */
async function withDelvGateOn(fn) {
  const orig = process.env.SL_PARTS_AUTO_WRITE_DELV;
  process.env.SL_PARTS_AUTO_WRITE_DELV = 'true';
  try {
    return await fn();
  } finally {
    if (orig === undefined) delete process.env.SL_PARTS_AUTO_WRITE_DELV;
    else process.env.SL_PARTS_AUTO_WRITE_DELV = orig;
  }
}

test('SL_INVOICE_DELVCFM_STEPS — 7 SP(Lua 3스텝 제외), 순서·serviceSeq·block이 probe §1.3 KWF 재조회와 일치', () => {
  assert.deepEqual(
    SL_INVOICE_DELVCFM_STEPS.map((s) => ({ sp: s.sp, serviceSeq: s.serviceSeq, block: s.block })),
    [
      { sp: '_SCOMCloseItemCheck', serviceSeq: 2639, block: 'DataBlock2' }, // ord2
      { sp: '_SSLInvoiceDelvCfmCheck', serviceSeq: 2328, block: 'DataBlock1' }, // ord3
      { sp: '_SCOMConfirmCheck', serviceSeq: 2609, block: 'DataBlock1' }, // ord5
      { sp: '_SSLInvoiceDelvCfmSave', serviceSeq: 2328, block: 'DataBlock1' }, // ord6
      { sp: '_SSLDeleteInvoiceOutSum', serviceSeq: 4784, block: 'DataBlock1' }, // ord7
      { sp: '_SLGInOutDailyBatch', serviceSeq: 2619, block: 'DataBlock1' }, // ord9
      { sp: '_SSLCreateInvoiceOutSum', serviceSeq: 4784, block: 'DataBlock1' }, // ord10
    ],
  );
  assert.deepEqual([...SL_INVOICE_DELVCFM_SP_WHITELIST].sort(), [
    '_SCOMCloseItemCheck', '_SCOMConfirmCheck', '_SLGInOutDailyBatch', '_SSLCreateInvoiceOutSum',
    '_SSLDeleteInvoiceOutSum', '_SSLInvoiceDelvCfmCheck', '_SSLInvoiceDelvCfmSave',
  ].sort());
});

test('isPartsAutoDelvWriteEnabled — 미설정/false면 차단, "true"만 통과 (SL_PARTS_AUTO_WRITE_DELV)', () => {
  const orig = process.env.SL_PARTS_AUTO_WRITE_DELV;
  try {
    delete process.env.SL_PARTS_AUTO_WRITE_DELV;
    assert.equal(isPartsAutoDelvWriteEnabled(), false);
    process.env.SL_PARTS_AUTO_WRITE_DELV = 'false';
    assert.equal(isPartsAutoDelvWriteEnabled(), false);
    process.env.SL_PARTS_AUTO_WRITE_DELV = 'TRUE';
    assert.equal(isPartsAutoDelvWriteEnabled(), false, '대소문자 무관 정확히 소문자 true만 허용');
    process.env.SL_PARTS_AUTO_WRITE_DELV = 'true';
    assert.equal(isPartsAutoDelvWriteEnabled(), true);
  } finally {
    if (orig === undefined) delete process.env.SL_PARTS_AUTO_WRITE_DELV;
    else process.env.SL_PARTS_AUTO_WRITE_DELV = orig;
  }
});

test('buildDelvCfmStepRows — _SCOMCloseItemCheck: distinct ItemSeq + self ServiceSeq/MethodSeq(2327/7) + 헤더 Date/DateYM/BizUnit/DeptSeq', () => {
  const rows = buildDelvCfmStepRows('_SCOMCloseItemCheck', {
    workingTag: 'A', invoiceSeq: 347307, isDelvCfm: '1', items: DELVCFM_ITEMS, header: DELVCFM_HEADER,
  });
  assert.equal(rows.length, 2, '중복 ItemSeq(111,111,222) → distinct 2행');
  assert.deepEqual(rows, [
    { WorkingTag: 'A', ItemSeq: 111, Date: '20260724', DateYM: '202607', BizUnit: 5, DeptSeq: 838, ServiceSeq: 2327, MethodSeq: 7 },
    { WorkingTag: 'A', ItemSeq: 222, Date: '20260724', DateYM: '202607', BizUnit: 5, DeptSeq: 838, ServiceSeq: 2327, MethodSeq: 7 },
  ]);
});

test('buildDelvCfmStepRows — InvoiceSeq/IsDelvCfm 4종(DelvCfmCheck/DelvCfmSave/DeleteOutSum/CreateOutSum) 동일 봉투 shape', () => {
  for (const sp of ['_SSLInvoiceDelvCfmCheck', '_SSLInvoiceDelvCfmSave', '_SSLDeleteInvoiceOutSum', '_SSLCreateInvoiceOutSum']) {
    const rows = buildDelvCfmStepRows(sp, { workingTag: 'D', invoiceSeq: 347307, isDelvCfm: '0', items: DELVCFM_ITEMS, header: DELVCFM_HEADER });
    assert.deepEqual(rows, [{ WorkingTag: 'D', InvoiceSeq: 347307, IsDelvCfm: '0' }], `${sp} shape 불일치`);
  }
});

test('buildDelvCfmStepRows — _SCOMConfirmCheck: CfmSeq=invoiceSeq/CfmSerl=0/CfmSubSerl=0 + TableName=_TSLInvoice', () => {
  const rows = buildDelvCfmStepRows('_SCOMConfirmCheck', { workingTag: 'A', invoiceSeq: 347307, isDelvCfm: '1', items: [], header: DELVCFM_HEADER });
  assert.deepEqual(rows, [{ WorkingTag: 'A', TableName: '_TSLInvoice', CfmSeq: 347307, CfmSerl: 0, CfmSubSerl: 0 }]);
});

test('buildDelvCfmStepRows — _SLGInOutDailyBatch: InOutSeq=invoiceSeq, InOutType=10(지배값), WorkingTag 그대로 전달', () => {
  const a = buildDelvCfmStepRows('_SLGInOutDailyBatch', { workingTag: 'A', invoiceSeq: 347307, isDelvCfm: '1', items: [], header: DELVCFM_HEADER });
  const d = buildDelvCfmStepRows('_SLGInOutDailyBatch', { workingTag: 'D', invoiceSeq: 347307, isDelvCfm: '0', items: [], header: DELVCFM_HEADER });
  assert.deepEqual(a, [{ WorkingTag: 'A', InOutSeq: 347307, InOutType: 10 }]);
  assert.deepEqual(d, [{ WorkingTag: 'D', InOutSeq: 347307, InOutType: 10 }]);
});

test('buildDelvCfmStepRows — 미등록 SP는 throw(체인 전용 함수, 임의 SP명 주입 방지)', () => {
  assert.throws(() => buildDelvCfmStepRows('_UnknownSp', { workingTag: 'A', invoiceSeq: 1, isDelvCfm: '1', items: [], header: {} }), /미등록 스텝 SP/);
});

test('execInvoiceDelvCfmChain — 게이트 off면 pool.request/Transaction 전에 차단(SL_PARTS_AUTO_WRITE_DELV)', async () => {
  const orig = process.env.SL_PARTS_AUTO_WRITE_DELV;
  delete process.env.SL_PARTS_AUTO_WRITE_DELV;
  const pool = { request() { throw new Error('게이트 off인데 pool.request 호출됨'); } };
  try {
    await assert.rejects(
      () => execInvoiceDelvCfmChain(pool, { invoiceSeq: 1, workingTag: 'A' }, 7),
      /SL_PARTS_AUTO_WRITE_DELV/,
    );
  } finally {
    if (orig === undefined) delete process.env.SL_PARTS_AUTO_WRITE_DELV;
    else process.env.SL_PARTS_AUTO_WRITE_DELV = orig;
  }
});

test('execInvoiceDelvCfmChain — workingTag가 A/D 화이트리스트 밖이면 즉시 throw(게이트 켜져도 DB 미접촉)', async () => {
  const pool = { request() { throw new Error('workingTag 검증 전에 pool.request 호출됨'); } };
  await withDelvGateOn(async () => {
    for (const bad of ['U', 'a', '', null, undefined, 'X']) {
      await assert.rejects(
        () => execInvoiceDelvCfmChain(pool, { invoiceSeq: 1, workingTag: bad }, 7),
        /workingTag/,
      );
    }
  });
});

test('execInvoiceDelvCfmChain — invoiceSeq가 양의 정수 아니면 throw(DB 미접촉)', async () => {
  const pool = { request() { throw new Error('invoiceSeq 검증 전에 pool.request 호출됨'); } };
  await withDelvGateOn(async () => {
    for (const bad of [0, -1, 1.5, NaN, null, undefined]) {
      await assert.rejects(() => execInvoiceDelvCfmChain(pool, { invoiceSeq: bad, workingTag: 'A' }, 7));
    }
  });
});

test('execInvoiceDelvCfmChain — 7 SP 순서 실행 + 스텝별 ServiceSeq/블록 바인딩 일치 + commit + ok:true (workingTag=A)', async () => {
  const driver = installFakeSqlDriver();
  for (const step of SL_INVOICE_DELVCFM_STEPS) driver.state.queue.push({ recordset: [{ Status: 0 }] });
  const pool = makeDelvCfmFakePool(DELVCFM_HEADER, DELVCFM_ITEMS);
  try {
    await withDelvGateOn(async () => {
      const result = await execInvoiceDelvCfmChain(pool, { invoiceSeq: 347307, workingTag: 'A' }, 7);
      assert.equal(result.ok, true);
      assert.deepEqual(driver.state.calls.map((c) => c.sp), SL_INVOICE_DELVCFM_STEPS.map((s) => s.sp));
      for (let i = 0; i < SL_INVOICE_DELVCFM_STEPS.length; i += 1) {
        assert.equal(driver.state.calls[i].serviceSeq, SL_INVOICE_DELVCFM_STEPS[i].serviceSeq, `${SL_INVOICE_DELVCFM_STEPS[i].sp} ServiceSeq`);
      }
      const bySp = (sp) => driver.state.calls.find((c) => c.sp === sp).xmlDocument;
      assert.ok(bySp('_SCOMCloseItemCheck').includes('<DataBlock2>') && !bySp('_SCOMCloseItemCheck').includes('<DataBlock1>'));
      assert.ok(bySp('_SLGInOutDailyBatch').includes('<DataBlock1>') && !bySp('_SLGInOutDailyBatch').includes('<DataBlock2>'));
      assert.ok(bySp('_SSLInvoiceDelvCfmSave').includes('<WorkingTag>A</WorkingTag>'), 'ord6은 원본 WorkingTag(A)를 그대로 전송해야 _SCOMLog A=무로그 유지');
      assert.ok(bySp('_SLGInOutDailyBatch').includes('<InOutType>10</InOutType>'));
    });
    const tx = driver.state.txInstances[0];
    assert.equal(tx.committed, true);
    assert.equal(tx.rolledBack, false);
  } finally {
    driver.restore();
  }
});

test('execInvoiceDelvCfmChain — workingTag=D: IsDelvCfm=0/WorkingTag=D가 ord6/ord9 봉투에 실린다(원복 경로)', async () => {
  const driver = installFakeSqlDriver();
  for (const step of SL_INVOICE_DELVCFM_STEPS) driver.state.queue.push({ recordset: [{ Status: 0 }] });
  const pool = makeDelvCfmFakePool({ ...DELVCFM_HEADER, IsDelvCfm: '1' }, DELVCFM_ITEMS);
  try {
    await withDelvGateOn(async () => {
      const result = await execInvoiceDelvCfmChain(pool, { invoiceSeq: 347307, workingTag: 'D' }, 7);
      assert.equal(result.ok, true);
      const bySp = (sp) => driver.state.calls.find((c) => c.sp === sp).xmlDocument;
      assert.ok(bySp('_SSLInvoiceDelvCfmSave').includes('<WorkingTag>D</WorkingTag>') && bySp('_SSLInvoiceDelvCfmSave').includes('<IsDelvCfm>0</IsDelvCfm>'));
      assert.ok(bySp('_SLGInOutDailyBatch').includes('<WorkingTag>D</WorkingTag>'));
      assert.ok(bySp('_SSLDeleteInvoiceOutSum').includes('<IsDelvCfm>0</IsDelvCfm>'), 'D 경로는 IsDelvCfm=0 → _SSLDeleteInvoiceOutSum이 실역산 발화 대상');
    });
  } finally {
    driver.restore();
  }
});

test('execInvoiceDelvCfmChain — ord9(_SLGInOutDailyBatch) Status≠0(음수재고 통제 위반) → rollback, ord10 미실행, ok:false', async () => {
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [{ Status: 0 }] }, // ord2
    { recordset: [{ Status: 0 }] }, // ord3
    { recordset: [{ Status: 0 }] }, // ord5
    { recordset: [{ Status: 0 }] }, // ord6
    { recordset: [{ Status: 0 }] }, // ord7
    { recordset: [{ Status: 9101, Result: '재고가 부족합니다' }] }, // ord9 — MinusCheck 위반이 그대로 반환행에 실림
  );
  const pool = makeDelvCfmFakePool(DELVCFM_HEADER, DELVCFM_ITEMS);
  try {
    await withDelvGateOn(async () => {
      const result = await execInvoiceDelvCfmChain(pool, { invoiceSeq: 347307, workingTag: 'A' }, 7);
      assert.equal(result.ok, false);
      assert.equal(result.rows[0].Result, '재고가 부족합니다');
      assert.equal(driver.state.calls.length, 6, 'ord9까지만 실행(ord10 _SSLCreateInvoiceOutSum 미실행)');
    });
    const tx = driver.state.txInstances[0];
    assert.equal(tx.rolledBack, true);
    assert.equal(tx.committed, false);
  } finally {
    driver.restore();
  }
});

test('execInvoiceDelvCfmChain — SMSalesCrtKind=8017001(SalesDelv 대상)이면 throw, tx/SP 미실행(범위 밖 체인 오적용 차단)', async () => {
  const driver = installFakeSqlDriver();
  const pool = makeDelvCfmFakePool({ ...DELVCFM_HEADER, SMSalesCrtKind: 8017001 }, DELVCFM_ITEMS);
  try {
    await withDelvGateOn(async () => {
      await assert.rejects(
        () => execInvoiceDelvCfmChain(pool, { invoiceSeq: 347307, workingTag: 'A' }, 7),
        /8017001/,
      );
    });
    assert.equal(driver.state.calls.length, 0, 'SP 미실행');
    assert.equal(driver.state.txInstances.length, 0, 'tx 미개시');
  } finally {
    driver.restore();
  }
});

test('execInvoiceDelvCfmChain — 존재하지 않는 InvoiceSeq → throw(헤더 조회 0행)', async () => {
  const pool = makeDelvCfmFakePool(null, []);
  await withDelvGateOn(async () => {
    await assert.rejects(
      () => execInvoiceDelvCfmChain(pool, { invoiceSeq: 999999999, workingTag: 'A' }, 7),
      /찾을 수 없습니다/,
    );
  });
});

// ===========================================================================
// sl-parts-auto Phase 4 Task 3 — execBillSaveChain / execBillDeleteChain
// (docs/erp-sl-parts-auto/probes/screen_3569_bill.md §2/§3/§7,
//  docs/erp-sl-parts-auto/probes/invoice_to_bill_jump.md §1/§6, 2026-07-26 근거)
// ===========================================================================

test('BILL_SAVE_STEPS — 20스텝, 순서·serviceSeq·block이 P0 §2 표와 일치', () => {
  assert.deepEqual(
    BILL_SAVE_STEPS.map((s) => ({ sp: s.sp, serviceSeq: s.serviceSeq, block: s.block })),
    [
      { sp: '_SCOMGetCloseTypeQuery', serviceSeq: 4960, block: 'DataBlock1' },
      { sp: '_SCOMCloseCheck', serviceSeq: 2639, block: 'DataBlock1' },
      { sp: '_SCOMCloseItemCheck', serviceSeq: 2639, block: 'DataBlock2' },
      { sp: '_SSLDeleteSalesSum', serviceSeq: 4784, block: 'DataBlock1' },
      { sp: '_SSLDeleteBillSum', serviceSeq: 4784, block: 'DataBlock1' },
      { sp: '_SSLSalesCheck', serviceSeq: 2629, block: 'DataBlock1' },
      { sp: '_SSLSalesItemCheck', serviceSeq: 2629, block: 'DataBlock2' },
      { sp: '_SSLBillCheck', serviceSeq: 2637, block: 'DataBlock1' },
      { sp: '_SSLBillItemCheck', serviceSeq: 2637, block: 'DataBlock3' },
      { sp: '_SSLSalesBillRelationCheck', serviceSeq: 3048, block: 'DataBlock1' },
      { sp: '_SSLSalesSave', serviceSeq: 2629, block: 'DataBlock1' },
      { sp: '_SSLSalesItemSave', serviceSeq: 2629, block: 'DataBlock2' },
      { sp: '_SCOMSourceDailySave', serviceSeq: 3181, block: 'DataBlock1' },
      { sp: '_SSLSetItemSalesAppSave', serviceSeq: 3151, block: 'DataBlock1' },
      { sp: '_SSLCreateSalesSum', serviceSeq: 4784, block: 'DataBlock1' },
      { sp: '_SSLBillSave', serviceSeq: 2637, block: 'DataBlock1' },
      { sp: '_SSLBillItemSave', serviceSeq: 2637, block: 'DataBlock3' },
      { sp: '_SSLSalesBillRelationSave', serviceSeq: 3048, block: 'DataBlock1' },
      { sp: '_SLGInOutDailyBatch', serviceSeq: 2619, block: 'DataBlock1' },
      { sp: '_SSLCreateBillSum', serviceSeq: 4784, block: 'DataBlock1' },
    ],
  );
  assert.equal(BILL_SAVE_STEPS.length, 20);
  assert.deepEqual([...BILL_SAVE_SP_WHITELIST].sort(), BILL_SAVE_STEPS.map((s) => s.sp).sort());
  assert.equal(BILL_SAVE_SP_WHITELIST.size, 20, '20개 SP 전부 유니크(중복 0)');
});

test('BILL_DELETE_STEPS — 11스텝, 순서·serviceSeq·block이 P0 §7 표와 일치', () => {
  assert.deepEqual(
    BILL_DELETE_STEPS.map((s) => ({ sp: s.sp, serviceSeq: s.serviceSeq, block: s.block })),
    [
      { sp: '_SCOMGetCloseTypeQuery', serviceSeq: 4960, block: 'DataBlock1' },
      { sp: '_SCOMCloseCheck', serviceSeq: 2639, block: 'DataBlock1' },
      { sp: '_SCOMCloseItemCheck', serviceSeq: 2639, block: 'DataBlock2' },
      { sp: '_SSLDeleteBillSum', serviceSeq: 4784, block: 'DataBlock1' },
      { sp: '_SSLDeleteSalesSum', serviceSeq: 4784, block: 'DataBlock1' },
      { sp: '_SCOMSourceDailySave', serviceSeq: 3181, block: 'DataBlock1' },
      { sp: '_SSLBillCheck', serviceSeq: 2637, block: 'DataBlock1' },
      { sp: '_SSLSalesCheck', serviceSeq: 2629, block: 'DataBlock1' },
      { sp: '_SSLBillRelationDelete', serviceSeq: 2637, block: 'DataBlock1' },
      { sp: '_SSLSalesDelete', serviceSeq: 2629, block: 'DataBlock1' },
      { sp: '_SLGInOutDailyBatch', serviceSeq: 2619, block: 'DataBlock1' },
    ],
  );
  assert.equal(BILL_DELETE_STEPS.length, 11);
  assert.deepEqual([...BILL_DELETE_SP_WHITELIST].sort(), BILL_DELETE_STEPS.map((s) => s.sp).sort());
  assert.equal(BILL_DELETE_SP_WHITELIST.size, 11, '11개 SP 전부 유니크(중복 0)');
});

test('isPartsAutoBillWriteEnabled — 미설정/false면 차단, "true"만 통과 (SL_PARTS_AUTO_WRITE_BILL)', () => {
  const orig = process.env.SL_PARTS_AUTO_WRITE_BILL;
  try {
    delete process.env.SL_PARTS_AUTO_WRITE_BILL;
    assert.equal(isPartsAutoBillWriteEnabled(), false);
    process.env.SL_PARTS_AUTO_WRITE_BILL = 'false';
    assert.equal(isPartsAutoBillWriteEnabled(), false);
    process.env.SL_PARTS_AUTO_WRITE_BILL = 'TRUE';
    assert.equal(isPartsAutoBillWriteEnabled(), false, '대소문자 무관 정확히 소문자 true만 허용');
    process.env.SL_PARTS_AUTO_WRITE_BILL = 'true';
    assert.equal(isPartsAutoBillWriteEnabled(), true);
  } finally {
    if (orig === undefined) delete process.env.SL_PARTS_AUTO_WRITE_BILL;
    else process.env.SL_PARTS_AUTO_WRITE_BILL = orig;
  }
});

test('applyBillDraftDefaults — §6.2 파생확정 14필드 채움, BillDate=opts.billDate, OppAccSeq는 손대지 않음', () => {
  const header = {
    BizUnit: 1, SMExpKind: 8009001, DeptSeq: 885, EmpSeq: 1405, CustSeq: 86810, CurrSeq: 1, ExRate: 1, Remark: '',
    BillDate: null, SMBillType: null, UMBillKind: null, Gwon: null, Ho: null, FundArrangeDate: null, PrnReqDate: null,
    SMBilling: null, IsPrint: null, IsDate: null, IsCust: null, EvidSeq: null, AccSeq: null, VatAccSeq: null, OppAccSeq: null,
    TotCurAmt: 24000, TotVat: 2400, TotAmt: 26400,
  };
  const items = [{ Qty: 2, Price: 12000, CurAmt: 24000, CurVAT: 2400, DomAmt: 24000, DomVAT: 2400, Remark: '', BillPrtDate: null, KorPrice: null }];
  const { header: outH, items: outItems } = applyBillDraftDefaults(header, items, { billDate: '20260726' });

  assert.equal(outH.BillDate, '20260726');
  for (const [key, val] of Object.entries(BILL_HEADER_CONSTANT_DEFAULTS)) {
    assert.equal(outH[key], val, `${key} 기본값 불일치`);
  }
  assert.equal(outH.OppAccSeq, null, 'OppAccSeq는 지어내지 않음(caller-required)');
  assert.equal(outH.BizUnit, 1, '이미 있는 값은 보존');

  assert.equal(outItems[0].BillPrtDate, '20260726', 'BillPrtDate = header.BillDate 파생');
  assert.equal(outItems[0].KorPrice, BILL_ITEM_CONSTANT_DEFAULTS.KorPrice);
  assert.equal(outItems[0].Qty, 2, '기존 라인값 보존');

  // 순수함수 — 입력 변형 없음
  assert.equal(header.BillDate, null);
  assert.equal(items[0].BillPrtDate, null);
});

test('applyBillDraftDefaults — 서버 오늘(billDate 미지정) 사용, 이미 채워진 필드는 덮어쓰지 않음', () => {
  const { header: outH } = applyBillDraftDefaults({ IsPrint: '1' }, []);
  assert.match(outH.BillDate, /^\d{8}$/, '서버 오늘 YYYYMMDD');
  assert.equal(outH.IsPrint, '1', 'caller가 이미 준 값은 상수로 덮어쓰지 않음');
  assert.equal(outH.IsDate, BILL_HEADER_CONSTANT_DEFAULTS.IsDate, '미공급 필드만 기본값 적용');
});

test('buildBillSaveStepRows — _SSLBillCheck: 27열 NOT NULL 헤더 전체(P0 §4-2) + billSeq=0(신규)', () => {
  const header = {
    BizUnit: 1, SMExpKind: 8009001, BillDate: '20260726', SMBillType: 8026001, UMBillKind: 8027001,
    DeptSeq: 885, EmpSeq: 1405, CustSeq: 86810, CurrSeq: 1, ExRate: 1, Gwon: '', Ho: '',
    FundArrangeDate: '', PrnReqDate: '', SMBilling: 8027002, IsPrint: '0', IsDate: '1', IsCust: '1',
    EvidSeq: 84, Remark: '', AccSeq: 0, VatAccSeq: 47, OppAccSeq: 16,
  };
  const rows = buildBillSaveStepRows('_SSLBillCheck', { header, items: [], billSeq: 0, salesSeq: 0 });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].WorkingTag, 'A');
  assert.equal(rows[0].BillSeq, 0);
  for (const key of Object.keys(header)) assert.equal(rows[0][key], header[key], `${key} 누락/불일치`);
});

test('buildBillSaveStepRows — _SCOMSourceDailySave: sourceLinks 미지정=0행(BLANK), 지정 시 From=18/To=20(§1.3 확정)', () => {
  assert.deepEqual(buildBillSaveStepRows('_SCOMSourceDailySave', { header: {}, items: [], salesSeq: 555 }), []);
  const items = [{ _salesSerl: 5 }];
  const rows = buildBillSaveStepRows('_SCOMSourceDailySave', {
    header: {}, items, salesSeq: 555, sourceLinks: [{ invoiceSeq: 347327, invoiceSerl: 1, qty: 2, stdQty: 2 }],
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].FromTableSeq, 18);
  assert.equal(rows[0].FromSeq, 347327);
  assert.equal(rows[0].ToTableSeq, 20);
  assert.equal(rows[0].ToSeq, 555);
  assert.equal(rows[0].ToSerl, 5, '동일 인덱스 아이템의 _salesSerl 사이드카 승계');
});

test('buildBillSaveStepRows — 미등록 SP는 throw(체인 전용 함수)', () => {
  assert.throws(() => buildBillSaveStepRows('_UnknownSp', {}), /미등록 스텝 SP/);
});

test('buildBillSaveStepRows — _SSLDeleteSalesSum/_SSLDeleteBillSum: 신규생성(seq=0)이면 0행, 기존값 있으면 1행', () => {
  assert.deepEqual(buildBillSaveStepRows('_SSLDeleteSalesSum', { header: {}, items: [], salesSeq: 0, billSeq: 0 }), []);
  assert.deepEqual(buildBillSaveStepRows('_SSLDeleteSalesSum', { header: {}, items: [], salesSeq: 555, billSeq: 0 }),
    [{ WorkingTag: 'A', SalesSeq: 555 }]);
});

const BILL_SAVE_TEST_HEADER = Object.freeze({
  BizUnit: 1, SMExpKind: 8009001, DeptSeq: 885, EmpSeq: 1405, CustSeq: 86810, CurrSeq: 1, ExRate: 1, Remark: '',
  BillDate: '20260726', SMBillType: 8026001, UMBillKind: 8027001, Gwon: '', Ho: '', FundArrangeDate: '',
  PrnReqDate: '', SMBilling: 8027002, IsPrint: '0', IsDate: '1', IsCust: '1', EvidSeq: 84,
  AccSeq: 0, VatAccSeq: 47, OppAccSeq: 16,
});
// [리뷰반영] items가 Sales 라인 필수 5종(ItemSeq/UnitSeq/STDUnitSeq/WHSeq/STDQty)을 실어야
// assertSalesItemLineFields 가드를 통과한다(ItemSeq가 생기면 _SCOMCloseItemCheck(ord4)도 더 이상
// 0행 스킵이 아니라 실행된다 — 아래 BILL_SAVE_EXECUTED_SPS/큐가 그 변화를 반영).
const BILL_SAVE_TEST_ITEMS = Object.freeze([
  {
    Qty: 2, Price: 12000, CurAmt: 24000, CurVAT: 2400, DomAmt: 24000, DomVAT: 2400, Remark: '',
    BillPrtDate: '20260726', KorPrice: 0,
    ItemSeq: 445566, UnitSeq: 1, STDUnitSeq: 1, STDQty: 2, WHSeq: 782, LotNo: '', SerialNo: '',
  },
]);

/** execBillSaveChain 정상경로에서 실제로 EXEC되는(0행 스킵되지 않는) 17스텝 순서 — 위 헤더/아이템
 *  조합(ItemSeq 보유→CloseItemCheck 실행·sourceLinks 없음·InOutType=20 확정, Task 6b)일 때
 *  buildBillSaveStepRows 판정과 일치(3스텝 스킵: DeleteSalesSum/DeleteBillSum/SourceDailySave —
 *  SourceDailySave는 sourceLinks 미지정이라 여전히 BLANK 가드로 스킵). */
const BILL_SAVE_EXECUTED_SPS = [
  '_SCOMGetCloseTypeQuery', '_SCOMCloseCheck', '_SCOMCloseItemCheck', '_SSLSalesCheck', '_SSLSalesItemCheck',
  '_SSLBillCheck', '_SSLBillItemCheck', '_SSLSalesBillRelationCheck', '_SSLSalesSave', '_SSLSalesItemSave',
  '_SSLSetItemSalesAppSave', '_SSLCreateSalesSum', '_SSLBillSave', '_SSLBillItemSave',
  '_SSLSalesBillRelationSave', '_SLGInOutDailyBatch', '_SSLCreateBillSum',
];

async function withBillGateOn(fn) {
  const orig = process.env.SL_PARTS_AUTO_WRITE_BILL;
  process.env.SL_PARTS_AUTO_WRITE_BILL = 'true';
  try {
    return await fn();
  } finally {
    if (orig === undefined) delete process.env.SL_PARTS_AUTO_WRITE_BILL;
    else process.env.SL_PARTS_AUTO_WRITE_BILL = orig;
  }
}

test('execBillSaveChain — 게이트 off면 Transaction/execute 전에 차단(SL_PARTS_AUTO_WRITE_BILL)', async () => {
  delete process.env.SL_PARTS_AUTO_WRITE_BILL;
  const driver = installFakeSqlDriver();
  try {
    await assert.rejects(
      () => execBillSaveChain({}, { header: BILL_SAVE_TEST_HEADER, items: BILL_SAVE_TEST_ITEMS }, 7),
      /SL_PARTS_AUTO_WRITE_BILL/,
    );
    assert.equal(driver.state.calls.length, 0);
    assert.equal(driver.state.txInstances.length, 0, '게이트 차단 시 Transaction도 생성되면 안 됨');
  } finally {
    driver.restore();
  }
});

test('execBillSaveChain — OppAccSeq 미공급/0이면 게이트 켜져도 Transaction 전에 throw(§6.3 caller-required)', async () => {
  const driver = installFakeSqlDriver();
  try {
    await withBillGateOn(async () => {
      for (const bad of [null, undefined, 0, -1, 'x']) {
        await assert.rejects(
          () => execBillSaveChain({}, { header: { ...BILL_SAVE_TEST_HEADER, OppAccSeq: bad }, items: BILL_SAVE_TEST_ITEMS }, 7),
          /OppAccSeq/,
        );
      }
    });
    assert.equal(driver.state.txInstances.length, 0, 'OppAccSeq 검증은 tx 생성 전');
  } finally {
    driver.restore();
  }
});

test('execBillSaveChain — 정상 경로: 17스텝 실행(3스텝 정상 스킵) + 양쪽 채번브리지(Sales/Bill) + commit + ok:true', async () => {
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [{ Status: 0 }] }, // _SCOMGetCloseTypeQuery
    { recordset: [{ Status: 0 }] }, // _SCOMCloseCheck
    { recordset: [{ Status: 0 }] }, // _SCOMCloseItemCheck (ItemSeq 보유 → 더 이상 스킵 아님)
    { recordset: [{ Status: 0, SalesSeq: 555 }] }, // _SSLSalesCheck — 채번 브리지
    { recordset: [{ Status: 0, IDX_NO: 1, SalesSerl: 5 }] }, // _SSLSalesItemCheck — Serl 브리지
    { recordset: [{ Status: 0, BillSeq: 999, BillNo: 'BILL-999' }] }, // _SSLBillCheck — 채번 브리지
    { recordset: [{ Status: 0, IDX_NO: 1, BillSerl: 3 }] }, // _SSLBillItemCheck — Serl 브리지
    { recordset: [{ Status: 0 }] }, // _SSLSalesBillRelationCheck
    { recordset: [{ Status: 0 }] }, // _SSLSalesSave
    { recordset: [{ Status: 0 }] }, // _SSLSalesItemSave
    { recordset: [{ Status: 0 }] }, // _SSLSetItemSalesAppSave
    { recordset: [{ Status: 0 }] }, // _SSLCreateSalesSum
    { recordset: [{ Status: 0 }] }, // _SSLBillSave
    { recordset: [{ Status: 0 }] }, // _SSLBillItemSave
    { recordset: [{ Status: 0 }] }, // _SSLSalesBillRelationSave
    { recordset: [{ Status: 0 }] }, // _SLGInOutDailyBatch (InOutType=20, Task 6b)
    { recordset: [{ Status: 0 }] }, // _SSLCreateBillSum
  );
  try {
    await withBillGateOn(async () => {
      const result = await execBillSaveChain({}, { header: BILL_SAVE_TEST_HEADER, items: BILL_SAVE_TEST_ITEMS }, 7);
      assert.equal(result.ok, true);
      assert.equal(result.billSeq, 999);
      assert.equal(result.billNo, 'BILL-999');
      assert.equal(result.salesSeq, 555);
      assert.deepEqual(driver.state.calls.map((c) => c.sp), BILL_SAVE_EXECUTED_SPS);
      // ord12 이후(BillItemSave/RelationSave 등)에는 브리지된 BillSerl/SalesSerl이 실려야 함
      const billItemSaveXml = driver.state.calls.find((c) => c.sp === '_SSLBillItemSave').xmlDocument;
      assert.ok(billItemSaveXml.includes('<BillSerl>3</BillSerl>'), 'BillItemSave에 브리지된 BillSerl 승계');
      const relSaveXml = driver.state.calls.find((c) => c.sp === '_SSLSalesBillRelationSave').xmlDocument;
      assert.ok(relSaveXml.includes('<SalesSerl>5</SalesSerl>'), 'RelationSave에 브리지된 SalesSerl 승계');
      assert.ok(relSaveXml.includes('<BillSeq>999</BillSeq>'));
      assert.ok(relSaveXml.includes('<SalesSeq>555</SalesSeq>'));
    });
    const tx = driver.state.txInstances[0];
    assert.equal(tx.committed, true);
    assert.equal(tx.rolledBack, false);
  } finally {
    driver.restore();
  }
});

test('execBillSaveChain — _SSLBillCheck Status≠0 → rollback, 이후 스텝(BillItemCheck 등) 미실행, ok:false', async () => {
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [{ Status: 0 }] }, // _SCOMGetCloseTypeQuery
    { recordset: [{ Status: 0 }] }, // _SCOMCloseCheck
    { recordset: [{ Status: 0 }] }, // _SCOMCloseItemCheck
    { recordset: [{ Status: 0, SalesSeq: 555 }] }, // _SSLSalesCheck
    { recordset: [{ Status: 0, IDX_NO: 1, SalesSerl: 5 }] }, // _SSLSalesItemCheck
    { recordset: [{ Status: 6, Result: '중복된 세금계산서가 입력되었습니다' }] }, // _SSLBillCheck — 실패
  );
  try {
    await withBillGateOn(async () => {
      const result = await execBillSaveChain({}, { header: BILL_SAVE_TEST_HEADER, items: BILL_SAVE_TEST_ITEMS }, 7);
      assert.equal(result.ok, false);
      assert.equal(result.rows[0].Result, '중복된 세금계산서가 입력되었습니다');
      assert.equal(driver.state.calls.length, 6, '_SSLBillItemCheck 이후 미실행');
    });
    const tx = driver.state.txInstances[0];
    assert.equal(tx.rolledBack, true);
    assert.equal(tx.committed, false);
  } finally {
    driver.restore();
  }
});

test('execBillSaveChain — _SSLBillCheck echo에 BillSeq 없음(채번 실패) → throw+rollback', async () => {
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [{ Status: 0 }] },
    { recordset: [{ Status: 0 }] },
    { recordset: [{ Status: 0 }] }, // _SCOMCloseItemCheck
    { recordset: [{ Status: 0, SalesSeq: 555 }] },
    { recordset: [{ Status: 0, IDX_NO: 1, SalesSerl: 5 }] },
    { recordset: [{ Status: 0, BillSeq: 0, BillNo: '' }] }, // 채번 실패(BillSeq=0)
  );
  try {
    await withBillGateOn(async () => {
      await assert.rejects(
        () => execBillSaveChain({}, { header: BILL_SAVE_TEST_HEADER, items: BILL_SAVE_TEST_ITEMS }, 7),
        /세금계산서 채번 실패/,
      );
    });
    const tx = driver.state.txInstances[0];
    assert.equal(tx.rolledBack, true);
  } finally {
    driver.restore();
  }
});

// ─── [리뷰반영 Critical 1] assertSalesItemLineFields — Sales 라인 필수필드 앱 레이어 가드 ─────────

test('assertSalesItemLineFields — 5종(ItemSeq/UnitSeq/STDUnitSeq/WHSeq/STDQty) 전부 갖춘 라인은 통과(RED→GREEN)', () => {
  assert.doesNotThrow(() => assertSalesItemLineFields(BILL_SAVE_TEST_ITEMS.map((it) => ({ ...it }))));
});

test('assertSalesItemLineFields — RED: ItemSeq/UnitSeq/STDUnitSeq/WHSeq 누락/0이면 throw(필드명+인덱스 명시)', () => {
  for (const key of ['ItemSeq', 'UnitSeq', 'STDUnitSeq', 'WHSeq']) {
    for (const bad of [undefined, null, 0, -1, 'x']) {
      const items = [{ ...BILL_SAVE_TEST_ITEMS[0], [key]: bad }];
      assert.throws(
        () => assertSalesItemLineFields(items),
        new RegExp(`items\\[0\\]\\.${key}`),
        `${key}=${JSON.stringify(bad)}이면 throw해야 함`,
      );
    }
  }
});

test('assertSalesItemLineFields — RED: STDQty 누락/0/NaN이면 throw', () => {
  for (const bad of [undefined, null, 0, NaN, 'x']) {
    const items = [{ ...BILL_SAVE_TEST_ITEMS[0], STDQty: bad }];
    assert.throws(() => assertSalesItemLineFields(items), /items\[0\]\.STDQty/);
  }
});

test('assertSalesItemLineFields — GREEN: LotNo/SerialNo 빈 문자열/미공급은 정상(실측 53.8%/100% 공란)', () => {
  for (const variant of [
    { LotNo: '', SerialNo: '' },
    { LotNo: undefined, SerialNo: undefined },
    { LotNo: null, SerialNo: null },
  ]) {
    assert.doesNotThrow(() => assertSalesItemLineFields([{ ...BILL_SAVE_TEST_ITEMS[0], ...variant }]));
  }
});

test('assertSalesItemLineFields — GREEN: MngSalesSerl/IsSetItem 미공급은 가드 대상이 아님(SP 기본값과 정합)', () => {
  const items = [{ ...BILL_SAVE_TEST_ITEMS[0], MngSalesSerl: undefined, IsSetItem: undefined }];
  assert.doesNotThrow(() => assertSalesItemLineFields(items));
});

test('execBillSaveChain — RED→GREEN: Sales 라인 필수필드 누락이면 Transaction 열기 전에 throw(items[0].ItemSeq)', async () => {
  const driver = installFakeSqlDriver();
  try {
    await withBillGateOn(async () => {
      const badItems = [{ ...BILL_SAVE_TEST_ITEMS[0], ItemSeq: undefined }];
      await assert.rejects(
        () => execBillSaveChain({}, { header: BILL_SAVE_TEST_HEADER, items: badItems }, 7),
        /items\[0\]\.ItemSeq/,
      );
    });
    assert.equal(driver.state.txInstances.length, 0, 'Sales 라인 가드는 tx 생성 전에 막아야 함');
    assert.equal(driver.state.calls.length, 0);
  } finally {
    driver.restore();
  }
});

test('execBillSaveChain — RED→GREEN: WHSeq=0(창고 미공급)이면 Transaction 열기 전에 throw', async () => {
  const driver = installFakeSqlDriver();
  try {
    await withBillGateOn(async () => {
      const badItems = [{ ...BILL_SAVE_TEST_ITEMS[0], WHSeq: 0 }];
      await assert.rejects(
        () => execBillSaveChain({}, { header: BILL_SAVE_TEST_HEADER, items: badItems }, 7),
        /items\[0\]\.WHSeq/,
      );
    });
    assert.equal(driver.state.txInstances.length, 0);
  } finally {
    driver.restore();
  }
});

// ─── [리뷰반영 잠재 Critical 2] 기존 Sales/Bill 중복생성 가드 (_assertNoExistingSalesLink) ──────────

function makeExistingSalesFakePool(hitRow) {
  const calls = [];
  return {
    calls,
    request() {
      return {
        input(name, _type, value) { calls.push({ name, value }); return this; },
        async query() { return { recordset: hitRow ? [hitRow] : [] }; },
      };
    },
  };
}

test('execBillSaveChain — RED→GREEN: opts.sourceLinks의 InvoiceSeq에 이미 살아있는 SalesSeq가 있으면 Transaction 전에 throw', async () => {
  const driver = installFakeSqlDriver();
  const pool = makeExistingSalesFakePool({ InvoiceSeq: 347327, SalesSeq: 1597268 });
  try {
    await withBillGateOn(async () => {
      await assert.rejects(
        () => execBillSaveChain(
          pool, { header: BILL_SAVE_TEST_HEADER, items: BILL_SAVE_TEST_ITEMS }, 7,
          { sourceLinks: [{ invoiceSeq: 347327 }] },
        ),
        /InvoiceSeq=347327.*SalesSeq=1597268/,
      );
    });
    assert.equal(driver.state.txInstances.length, 0, '기존 Sales 발견 시 Transaction이 생성되면 안 됨');
    assert.deepEqual(pool.calls.map((c) => c.value), [347327], '조회 파라미터가 파라미터화(input)로 전달돼야 함');
  } finally {
    driver.restore();
  }
});

test('execBillSaveChain — GREEN: sourceLinks 있어도 기존 Sales가 없으면(no hit) 가드 통과 후 정상적으로 tx 진행', async () => {
  const driver = installFakeSqlDriver();
  const pool = makeExistingSalesFakePool(null);
  driver.state.queue.push(
    { recordset: [{ Status: 9999, Result: '의도적 실패(가드 통과 후 tx 진행 확인용)' }] }, // _SCOMGetCloseTypeQuery
  );
  try {
    await withBillGateOn(async () => {
      const result = await execBillSaveChain(
        pool, { header: BILL_SAVE_TEST_HEADER, items: BILL_SAVE_TEST_ITEMS }, 7,
        { sourceLinks: [{ invoiceSeq: 999999 }] },
      );
      assert.equal(result.ok, false); // 의도적 실패 — 여기 도달했다는 것 자체가 가드 통과 증거
      assert.equal(driver.state.calls.length, 1);
    });
    assert.equal(driver.state.txInstances.length, 1, '가드를 통과하면 Transaction이 생성돼야 함');
  } finally {
    driver.restore();
  }
});

test('execBillSaveChain — GREEN: sourceLinks 미지정이면 기존 Sales 확인 자체를 스킵(pool.request 미호출, 문서화된 한계)', async () => {
  const driver = installFakeSqlDriver();
  const pool = { request() { throw new Error('sourceLinks 없는데 pool.request가 호출됨'); } };
  driver.state.queue.push({ recordset: [{ Status: 9999 }] }); // _SCOMGetCloseTypeQuery
  try {
    await withBillGateOn(async () => {
      const result = await execBillSaveChain(pool, { header: BILL_SAVE_TEST_HEADER, items: BILL_SAVE_TEST_ITEMS }, 7);
      assert.equal(result.ok, false); // pool.request가 throw되지 않고 tx까지 도달했다는 증거
    });
  } finally {
    driver.restore();
  }
});

// ─── execBillDeleteChain (m22, 통제 원복 전용) ────────────────────────────────

function makeBillDeleteFakePool(headerRow, salesSeq, sourceDailyLinkRows) {
  let callIndex = 0;
  return {
    request() {
      const idx = callIndex;
      callIndex += 1;
      return {
        input() { return this; },
        async query() {
          if (idx === 0) return { recordset: headerRow ? [headerRow] : [] };
          if (idx === 1) return { recordset: salesSeq ? [{ SalesSeq: salesSeq }] : [] };
          if (idx === 2) return { recordset: sourceDailyLinkRows ?? [] }; // _queryBillForDelete 3번째 쿼리(Task 6b)
          return { recordset: [] };
        },
      };
    },
  };
}

const BILL_DELETE_TEST_HEADER = Object.freeze({
  BillSeq: 999, BizUnit: 1, SMExpKind: 8009001, BillDate: '20260726', SMBillType: 8026001,
  UMBillKind: 8027001, DeptSeq: 885, EmpSeq: 1405, CustSeq: 86810, CurrSeq: 1, ExRate: 1,
});

async function withBillGateOnForDelete(fn) { return withBillGateOn(fn); }

test('execBillDeleteChain — 게이트 off면 pool.request/Transaction 전에 차단(SL_PARTS_AUTO_WRITE_BILL)', async () => {
  delete process.env.SL_PARTS_AUTO_WRITE_BILL;
  const pool = { request() { throw new Error('게이트 off인데 pool.request 호출됨'); } };
  await assert.rejects(() => execBillDeleteChain(pool, { billSeq: 999 }, 7), /SL_PARTS_AUTO_WRITE_BILL/);
});

test('execBillDeleteChain — billSeq가 양의 정수 아니면 throw(DB 미접촉)', async () => {
  const pool = { request() { throw new Error('billSeq 검증 전에 pool.request 호출됨'); } };
  await withBillGateOnForDelete(async () => {
    for (const bad of [0, -1, 1.5, NaN, null, undefined]) {
      await assert.rejects(() => execBillDeleteChain(pool, { billSeq: bad }, 7));
    }
  });
});

test('execBillDeleteChain — 존재하지 않는 BillSeq → throw(헤더 조회 0행)', async () => {
  const pool = makeBillDeleteFakePool(null, 0);
  await withBillGateOnForDelete(async () => {
    await assert.rejects(() => execBillDeleteChain(pool, { billSeq: 999999999 }, 7), /찾을 수 없습니다/);
  });
});

test('execBillDeleteChain — 정상 경로: WorkingTag=D로 9스텝 실행(2스텝 정상 스킵) + commit + ok:true', async () => {
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [{ Status: 0 }] }, // _SCOMGetCloseTypeQuery
    { recordset: [{ Status: 0 }] }, // _SCOMCloseCheck
    { recordset: [{ Status: 0 }] }, // _SSLDeleteBillSum
    { recordset: [{ Status: 0 }] }, // _SSLDeleteSalesSum
    { recordset: [{ Status: 0 }] }, // _SSLBillCheck
    { recordset: [{ Status: 0 }] }, // _SSLSalesCheck
    { recordset: [{ Status: 0 }] }, // _SSLBillRelationDelete
    { recordset: [{ Status: 0 }] }, // _SSLSalesDelete
    { recordset: [{ Status: 0 }] }, // _SLGInOutDailyBatch (InOutType=20, Task 6b)
  );
  // fake pool의 3번째 query(_queryBillForDelete의 sourceDailyLinks 조회, idx=2)는 makeBillDeleteFakePool의
  // 기본 분기(recordset:[])라 0건 — 즉 이 통제에서 _SCOMSourceDailySave는 여전히 스킵(아래 별도 테스트가
  // 링크 존재 케이스를 커버).
  const pool = makeBillDeleteFakePool(BILL_DELETE_TEST_HEADER, 555);
  try {
    await withBillGateOnForDelete(async () => {
      const result = await execBillDeleteChain(pool, { billSeq: 999 }, 7);
      assert.equal(result.ok, true);
      assert.deepEqual(driver.state.calls.map((c) => c.sp), [
        '_SCOMGetCloseTypeQuery', '_SCOMCloseCheck', '_SSLDeleteBillSum', '_SSLDeleteSalesSum',
        '_SSLBillCheck', '_SSLSalesCheck', '_SSLBillRelationDelete', '_SSLSalesDelete', '_SLGInOutDailyBatch',
      ]);
      for (const c of driver.state.calls) {
        assert.ok(c.xmlDocument.includes('<WorkingTag>D</WorkingTag>'), `${c.sp} — WorkingTag=D 화이트리스트 준수`);
      }
      const relDeleteXml = driver.state.calls.find((c) => c.sp === '_SSLBillRelationDelete').xmlDocument;
      assert.ok(relDeleteXml.includes('<BillSeq>999</BillSeq>'));
      const salesDeleteXml = driver.state.calls.find((c) => c.sp === '_SSLSalesDelete').xmlDocument;
      assert.ok(salesDeleteXml.includes('<SalesSeq>555</SalesSeq>'));
      const inOutXml = driver.state.calls.find((c) => c.sp === '_SLGInOutDailyBatch').xmlDocument;
      assert.ok(inOutXml.includes('<InOutSeq>555</InOutSeq>'));
      assert.ok(inOutXml.includes('<InOutType>20</InOutType>'));
    });
    const tx = driver.state.txInstances[0];
    assert.equal(tx.committed, true);
    assert.equal(tx.rolledBack, false);
  } finally {
    driver.restore();
  }
});

test('execBillDeleteChain — _SSLBillRelationDelete Status≠0 → rollback, ord12(SalesDelete) 미실행, ok:false', async () => {
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [{ Status: 0 }] }, // _SCOMGetCloseTypeQuery
    { recordset: [{ Status: 0 }] }, // _SCOMCloseCheck
    { recordset: [{ Status: 0 }] }, // _SSLDeleteBillSum
    { recordset: [{ Status: 0 }] }, // _SSLDeleteSalesSum
    { recordset: [{ Status: 0 }] }, // _SSLBillCheck
    { recordset: [{ Status: 0 }] }, // _SSLSalesCheck
    { recordset: [{ Status: 7, Result: '자료가 등록되어 있지 않습니다' }] }, // _SSLBillRelationDelete — 실패
  );
  const pool = makeBillDeleteFakePool(BILL_DELETE_TEST_HEADER, 555);
  try {
    await withBillGateOnForDelete(async () => {
      const result = await execBillDeleteChain(pool, { billSeq: 999 }, 7);
      assert.equal(result.ok, false);
      assert.equal(driver.state.calls.length, 7, '_SSLSalesDelete 미실행');
    });
    const tx = driver.state.txInstances[0];
    assert.equal(tx.rolledBack, true);
  } finally {
    driver.restore();
  }
});

test('buildBillDeleteStepRows — 미등록 SP는 throw(체인 전용 함수)', () => {
  assert.throws(() => buildBillDeleteStepRows('_UnknownSp', {}), /미등록 스텝 SP/);
});

// ─── [Task 6b] _SCOMSourceDailySave 역전(WorkingTag='D') — slpp4-task6b-report.md §실험1 ────────

test('buildBillDeleteStepRows — _SCOMSourceDailySave: sourceDailyLinks 미지정/빈배열=0행(BLANK, 하위호환), 지정 시 WorkingTag=D로 원 링크 echo', () => {
  assert.deepEqual(buildBillDeleteStepRows('_SCOMSourceDailySave', {}), []);
  assert.deepEqual(buildBillDeleteStepRows('_SCOMSourceDailySave', { sourceDailyLinks: [] }), []);

  const link = {
    FromSeq: 175353, FromSerl: 1, FromSubSerl: 0, ToSeq: 1473914, ToSerl: 1, ToSubSerl: 0,
    FromQty: 2, FromSTDQty: 2, FromAmt: 0, FromVAT: 0, ToQty: 2, ToSTDQty: 2, PrevFromTableSeq: 0,
  };
  const rows = buildBillDeleteStepRows('_SCOMSourceDailySave', { sourceDailyLinks: [link] });
  assert.deepEqual(rows, [{
    WorkingTag: 'D', FromTableSeq: 18, FromSeq: 175353, FromSerl: 1, FromSubSerl: 0,
    ToTableSeq: 20, ToSeq: 1473914, ToSerl: 1, ToSubSerl: 0,
    FromQty: 2, FromSTDQty: 2, FromAmt: 0, FromVAT: 0, ToQty: 2, ToSTDQty: 2, PrevFromTableSeq: 0,
  }]);

  // 다중 라인(N개 링크)도 전부 WorkingTag=D로 개별 echo
  const rows2 = buildBillDeleteStepRows('_SCOMSourceDailySave', {
    sourceDailyLinks: [link, { ...link, FromSerl: 2, ToSerl: 2 }],
  });
  assert.equal(rows2.length, 2);
  assert.equal(rows2[1].FromSerl, 2);
  assert.equal(rows2[1].ToSerl, 2);
  for (const r of rows2) assert.equal(r.WorkingTag, 'D');
});

test('execBillDeleteChain — sourceDailyLinks가 있으면 _SCOMSourceDailySave가 스킵되지 않고 WorkingTag=D로 원 링크를 echo한다(Task 6b)', async () => {
  const driver = installFakeSqlDriver();
  driver.state.queue.push(
    { recordset: [{ Status: 0 }] }, // _SCOMGetCloseTypeQuery
    { recordset: [{ Status: 0 }] }, // _SCOMCloseCheck
    { recordset: [{ Status: 0 }] }, // _SSLDeleteBillSum
    { recordset: [{ Status: 0 }] }, // _SSLDeleteSalesSum
    { recordset: [{ Status: 0 }] }, // _SCOMSourceDailySave — 이제 실행됨
    { recordset: [{ Status: 0 }] }, // _SSLBillCheck
    { recordset: [{ Status: 0 }] }, // _SSLSalesCheck
    { recordset: [{ Status: 0 }] }, // _SSLBillRelationDelete
    { recordset: [{ Status: 0 }] }, // _SSLSalesDelete
    { recordset: [{ Status: 0 }] }, // _SLGInOutDailyBatch
  );
  const link = {
    FromSeq: 175353, FromSerl: 1, FromSubSerl: 0, ToSeq: 1473914, ToSerl: 1, ToSubSerl: 0,
    FromQty: 2, FromSTDQty: 2, FromAmt: 0, FromVAT: 0, ToQty: 2, ToSTDQty: 2, PrevFromTableSeq: 0,
  };
  const pool = makeBillDeleteFakePool(BILL_DELETE_TEST_HEADER, 555, [link]);
  try {
    await withBillGateOnForDelete(async () => {
      const result = await execBillDeleteChain(pool, { billSeq: 999 }, 7);
      assert.equal(result.ok, true);
      assert.deepEqual(driver.state.calls.map((c) => c.sp), [
        '_SCOMGetCloseTypeQuery', '_SCOMCloseCheck', '_SSLDeleteBillSum', '_SSLDeleteSalesSum',
        '_SCOMSourceDailySave', '_SSLBillCheck', '_SSLSalesCheck', '_SSLBillRelationDelete',
        '_SSLSalesDelete', '_SLGInOutDailyBatch',
      ]);
      const sdXml = driver.state.calls.find((c) => c.sp === '_SCOMSourceDailySave').xmlDocument;
      assert.ok(sdXml.includes('<WorkingTag>D</WorkingTag>'));
      assert.ok(sdXml.includes('<FromTableSeq>18</FromTableSeq>'));
      assert.ok(sdXml.includes('<FromSeq>175353</FromSeq>'));
      assert.ok(sdXml.includes('<ToTableSeq>20</ToTableSeq>'));
      assert.ok(sdXml.includes('<ToSeq>1473914</ToSeq>'));
    });
    const tx = driver.state.txInstances[0];
    assert.equal(tx.committed, true);
  } finally {
    driver.restore();
  }
});

// ---------------------------------------------------------------------------
// [R-30] 롤백 실패 은폐 방지 — 2026-07-29
// 실사고: 출장검사 통제 1차에서 롤백이 실패했는데 `catch {}` 가 삼켜, 호출측은 성공/실패를
//        구분할 수 없었고 운영 테이블에 잔재 1행이 남았다.
// 이 3본은 G1-10(변이 주입) 대상이다 — 수정을 `catch { /* 무시 */ }` 로 되돌리면
// 1번과 2번이 FAIL 해야 한다. FAIL 하지 않으면 이 테스트는 이빨이 없는 것이다.

test('[R-30] 롤백이 실패하면 err.rollbackFailed=true 로 승격되고 원래 에러는 보존된다', async () => {
  process.env.MRP_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.beginError = new Error('원래 실패 사유(연결 소진)');
  driver.state.rollbackError = new Error('롤백 실패: 연결이 이미 끊김');
  const origErr = console.error;
  const logged = [];
  console.error = (...a) => logged.push(a);
  try {
    let caught;
    try {
      await execWriteChain({}, 'itemSave', [{ OrderSeq: 1 }], 1);
    } catch (e) { caught = e; }
    assert.ok(caught, '에러가 전파되어야 한다');
    assert.match(caught.message, /원래 실패 사유/, '원래 에러가 롤백 에러로 덮이면 안 된다');
    assert.equal(caught.rollbackFailed, true, '롤백 실패가 플래그로 승격되어야 한다');
    assert.match(caught.rollbackError?.message ?? '', /롤백 실패/, '롤백 에러가 첨부되어야 한다');
    assert.ok(
      logged.some((a) => String(a[0]).includes('ROLLBACK FAILED')),
      '롤백 실패는 로그로도 남아야 한다 — 삼키면 안 된다',
    );
  } finally {
    console.error = origErr;
    driver.restore();
    delete process.env.MRP_WRITE_ENABLED;
  }
});

test('[R-30] 트랜잭션 미시작 등 무해한 롤백 실패는 소음을 만들지 않는다(rollbackFailed=false)', async () => {
  process.env.MRP_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.beginError = new Error('원래 실패 사유');
  driver.state.rollbackError = new Error('No transaction is active on this connection.');
  const origErr = console.error;
  const logged = [];
  console.error = (...a) => logged.push(a);
  try {
    let caught;
    try {
      await execWriteChain({}, 'itemSave', [{ OrderSeq: 1 }], 1);
    } catch (e) { caught = e; }
    assert.equal(caught.rollbackFailed, false, '잔재가 없는 경우는 위험으로 올리지 않는다');
    assert.equal(
      logged.some((a) => String(a[0]).includes('ROLLBACK FAILED')), false,
      '무해한 경우까지 error 로그를 내면 진짜 실패가 소음에 묻힌다',
    );
  } finally {
    console.error = origErr;
    driver.restore();
    delete process.env.MRP_WRITE_ENABLED;
  }
});

test('[R-30] 정상 롤백 경로는 동작이 완전히 동일하다(무회귀)', async () => {
  process.env.MRP_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.beginError = new Error('원래 실패 사유');
  try {
    let caught;
    try {
      await execWriteChain({}, 'itemSave', [{ OrderSeq: 1 }], 1);
    } catch (e) { caught = e; }
    assert.match(caught.message, /원래 실패 사유/);
    assert.equal(caught.rollbackFailed, undefined, '롤백이 성공하면 플래그가 서지 않아야 한다');
    assert.equal(driver.state.txInstances[0].rolledBack, true, '롤백은 여전히 시도되어야 한다');
  } finally {
    driver.restore();
    delete process.env.MRP_WRITE_ENABLED;
  }
});
