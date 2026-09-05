// frontend/lib/cpBoomFabWrite.test.mjs — 실행: cd frontend && node --test lib/cpBoomFabWrite.test.mjs
// DB 미접속 — 순수함수/게이트/체인정의/in-flight락은 pool 불필요. 실행기 본체는 ksXmlWrite.test.mjs의
// fake sql.Transaction/sql.Request 교체 기법(installFakeSqlDriver)을 그대로 차용한다(테스트 파일 간
// import 관행 없음 — bomHubMgmtWrite.test.mjs:168- 원형을 여기 복제).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import {
  CP_BOOM_FAB_CHAINS, CP_BOOM_FAB_WRITE_SP_WHITELIST, CP_BOOM_FAB_PGM,
  execCpBoomChain, execCpBoomChainSeq, itemRowsFor, setMRow, setDRows, serialRowsFromQuery, serialDeleteRows,
  withCpBoomLock, tryAcquireCpBoomLock, releaseCpBoomLock,
  assertStdMap, STD_NAMES_EXPECTED,
} from './cpBoomFabWrite.mjs';
import { buildWriteEnvelope } from './ksXmlWrite.mjs';
import { sql } from './db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------------------
// 체인 정의·화이트리스트
// ---------------------------------------------------------------------------

test('화이트리스트는 체인에서 파생되고 조회 SP 는 없다', () => {
  assert.ok(CP_BOOM_FAB_WRITE_SP_WHITELIST.has('_SDAItemUploadSave_WEB'));
  assert.ok(CP_BOOM_FAB_WRITE_SP_WHITELIST.has('EVDM_SPDProcItemAutoCreateDelete_WEB'));
  assert.ok(!CP_BOOM_FAB_WRITE_SP_WHITELIST.has('EVDM_SPDProcItemAutoCreateQuery_WEB'));
  assert.equal(CP_BOOM_FAB_CHAINS.items.serviceSeq, 5199);
  assert.equal(CP_BOOM_FAB_CHAINS.setD.pgmSeq, 2003654);
});

test('체인 정의 — 5계열 좌표(serviceSeq/blockName/pgmSeq/steps)', () => {
  assert.deepEqual(Object.keys(CP_BOOM_FAB_CHAINS).sort(), ['items', 'serialsDelete', 'serials', 'setD', 'setM'].sort());
  assert.equal(CP_BOOM_FAB_CHAINS.items.blockName, 'DataBlock1');
  assert.equal(CP_BOOM_FAB_CHAINS.items.pgmSeq, CP_BOOM_FAB_PGM.items);
  assert.equal(CP_BOOM_FAB_CHAINS.setM.blockName, 'DataBlock2');
  assert.equal(CP_BOOM_FAB_CHAINS.setM.pgmSeq, CP_BOOM_FAB_PGM.set);
  assert.equal(CP_BOOM_FAB_CHAINS.setD.blockName, 'DataBlock1');
  assert.equal(CP_BOOM_FAB_CHAINS.setD.requireSingleTag, true);
  assert.equal(CP_BOOM_FAB_CHAINS.serials.pgmSeq, CP_BOOM_FAB_PGM.serials);
  assert.deepEqual(CP_BOOM_FAB_CHAINS.serialsDelete.steps.map((s) => s.sp), ['EVDM_SPDProcItemAutoCreateDelete_WEB']);
  assert.deepEqual(CP_BOOM_FAB_CHAINS.serialsDelete.allowedTags, ['D']);
});

test('체인 정의는 중첩까지 동결(모듈 로드 후 변형 불가)', () => {
  assert.ok(Object.isFrozen(CP_BOOM_FAB_CHAINS));
  assert.ok(Object.isFrozen(CP_BOOM_FAB_CHAINS.items.steps));
  assert.ok(Object.isFrozen(CP_BOOM_FAB_CHAINS.items.steps[0]));
  assert.throws(() => { CP_BOOM_FAB_CHAINS.items.serviceSeq = 1; }, TypeError);
});

// ---------------------------------------------------------------------------
// 게이트
// ---------------------------------------------------------------------------

test('게이트 OFF 면 DB 접촉 없이 GATE_OFF', async () => {
  delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  const r = await execCpBoomChain(null, 'items', [{ WorkingTag: 'A' }], 603);
  assert.equal(r.ok, false);
  assert.equal(r.code, 'GATE_OFF');
});

test('userSeq 가 양의 정수가 아니면 BAD_USER(DB 도달 전)', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  try {
    for (const bad of [0, -1, 1.5, NaN, 'x', undefined, null]) {
      const r = await execCpBoomChain(null, 'items', [{ WorkingTag: 'A' }], bad);
      assert.deepEqual({ ok: r.ok, code: r.code }, { ok: false, code: 'BAD_USER' }, `userSeq=${bad}`);
    }
  } finally {
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

test('rows 빈 배열/501건 초과는 각각 EMPTY_ROWS/TOO_MANY_ROWS(DB 도달 전)', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  try {
    const empty = await execCpBoomChain(null, 'items', [], 603);
    assert.deepEqual({ ok: empty.ok, code: empty.code }, { ok: false, code: 'EMPTY_ROWS' });
    const tooMany = Array.from({ length: 501 }, () => ({ WorkingTag: 'A' }));
    const over = await execCpBoomChain(null, 'items', tooMany, 603);
    assert.deepEqual({ ok: over.ok, code: over.code }, { ok: false, code: 'TOO_MANY_ROWS' });
  } finally {
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

test('알 수 없는 action 은 BAD_ACTION(DB 도달 전)', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  try {
    const r = await execCpBoomChain(null, 'noSuchChain', [{ WorkingTag: 'A' }], 603);
    assert.deepEqual({ ok: r.ok, code: r.code }, { ok: false, code: 'BAD_ACTION' });
  } finally {
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

test('허용되지 않는 WorkingTag 는 BAD_TAG(DB 도달 전)', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  try {
    const r = await execCpBoomChain(null, 'serials', [{ WorkingTag: 'D' }], 603); // serials 는 A만 허용
    assert.deepEqual({ ok: r.ok, code: r.code }, { ok: false, code: 'BAD_TAG' });
  } finally {
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

test('setD 에 A 와 D 를 섞으면 BAD_TAG(봉투 분리 강제, DB 도달 전)', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  try {
    const rows = [{ WorkingTag: 'A', Sort: 0 }, { WorkingTag: 'D', Sort: 1 }];
    const r = await execCpBoomChain(null, 'setD', rows, 603);
    assert.equal(r.ok, false);
    assert.equal(r.code, 'BAD_TAG');
  } finally {
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

test('setD 에 단일 WorkingTag(A만) 는 실제로 체인을 실행해 통과한다(requireSingleTag는 혼합만 거부, T4 리뷰 I-5)', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.execQueue.push(
    { recordset: [{ Status: 0, Seq: 17, Serl: 1 }, { Status: 0, Seq: 17, Serl: 2 }] },
    { recordset: [{ Status: 0, Seq: 17, Serl: 1 }, { Status: 0, Seq: 17, Serl: 2 }] },
  );
  try {
    const rows = [{ WorkingTag: 'A', Sort: 0 }, { WorkingTag: 'A', Sort: 1 }];
    const r = await execCpBoomChain({}, 'setD', rows, 603);
    assert.equal(r.ok, true, '단일 태그(A만)는 게이트를 통과해 실제로 커밋되어야 한다');
    assert.equal(driver.state.execCalls.length, 2, 'Check·Save 2회 호출되어야 함');
    assert.equal(driver.state.execCalls[0].sp, 'EVDM_SPDProcItemAutoSetDCheck_WEB');
    assert.equal(driver.state.execCalls[1].sp, 'EVDM_SPDProcItemAutoSetDSave_WEB');
    const tx = driver.state.txInstances[0];
    assert.equal(tx.committed, true);
  } finally {
    driver.restore();
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

test('setD 에 U 는 BAD_TAG(T4 리뷰 I-3 — 낙관적 락 없이 blind UPDATE 되는 U는 P3까지 닫아 둔다, DB 도달 전)', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  try {
    const r = await execCpBoomChain(null, 'setD', [{ WorkingTag: 'U', Sort: 0 }], 603);
    assert.equal(r.ok, false);
    assert.equal(r.code, 'BAD_TAG');
    assert.equal(driver.state.execCalls.length, 0, 'DB 무접촉이어야 함');
  } finally {
    driver.restore();
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

// ---------------------------------------------------------------------------
// in-flight 락
// ---------------------------------------------------------------------------

test('in-flight 락 — 이중 획득 거부·해제 후 재획득', () => {
  assert.equal(tryAcquireCpBoomLock(), true);
  assert.equal(tryAcquireCpBoomLock(), false);
  releaseCpBoomLock();
  assert.equal(tryAcquireCpBoomLock(), true);
  releaseCpBoomLock();
});

test('BUSY: 락 점유 중 두 번째 호출은 DB 접촉 없이 BUSY, fn 미호출', async () => {
  assert.equal(tryAcquireCpBoomLock(), true); // 외부에서 선점
  let called = 0;
  const r = await withCpBoomLock(async () => { called += 1; return { ok: true }; });
  assert.deepEqual(r, { ok: false, code: 'BUSY', message: '다른 저장이 실행 중입니다' });
  assert.equal(called, 0, '점유 중이면 fn이 호출되면 안 됨');
  releaseCpBoomLock();

  // 정상 실행 후 해제, throw해도 해제(finally)
  const r2 = await withCpBoomLock(async () => { called += 1; return { ok: true, rows: [] }; });
  assert.deepEqual(r2, { ok: true, rows: [] });
  assert.equal(called, 1);
  assert.equal(tryAcquireCpBoomLock(), true, '정상 완료 후 락이 해제되어 재획득 가능해야 함');
  releaseCpBoomLock();

  await assert.rejects(() => withCpBoomLock(async () => { throw new Error('boom'); }), /boom/);
  assert.equal(tryAcquireCpBoomLock(), true, 'fn이 throw해도 락은 해제되어야 함(finally)');
  releaseCpBoomLock();
});

// ---------------------------------------------------------------------------
// 행 구성
// ---------------------------------------------------------------------------

test('행 구성: 품목 8행·세트 D 8행·호기 어댑터 공통헤더', () => {
  const items = itemRowsFor('CP56CXN-BOOM', 'CP56CXN', 20015358);
  assert.equal(items.length, 9);
  assert.equal(items[0].ItemNo, 'CP56CXN-BOOM');         // Sort0 제품 기준품목 = 붐 기종코드
  assert.equal(items[0].AssetSeq, 2);
  assert.equal(items[1].ItemNo, 'CPPOP-CP56CXN-BOOM-0001');
  assert.equal(items[8].ItemNo, 'CPPOP-CP56CXN-BOOM-0008');
  assert.ok(items.slice(1).every((r) => r.AssetSeq === 4), '공정품목 8건은 반제품');
  assert.equal(items[0].WorkingTag, 'A');
  assert.equal(items[0].TrunName, items[0].ItemName.replace(/\s+/g, ''));

  const d = setDRows(17, 20019999, Object.fromEntries(items.map((r, i) => [i, { ItemSeq: 1000 + i }])), {
    S01: 1176, S02: 1177, S03: 1178, S04: 1179, S05: 1180, S06: 1181,
  });
  assert.ok(d.every((r) => r.UMItemClassS === 20019999));
  assert.deepEqual(d.map((r) => r.ProcTypeSeq), [1176, 683, 1176, 1177, 1178, 1179, 1180, 1843, 1181]); // Sort0 기종품번=제관(S01)
  assert.equal(d[0].AssetSeq, 2, '세트 D Sort0 = 제품 기준품목');
  assert.ok(d.slice(1).every((r) => r.AssetSeq === 4));
  assert.ok(d.every((r) => r.ProcRev === '00' && r.Seq === 17));

  const s = serialRowsFromQuery([{ Sort: 0, ItemNo: 'X#0001' }, { Sort: 1, ItemNo: 'Y#0001' }]);
  assert.equal(s[1].DataSeq, 2);
  assert.equal(s[0].WorkingTag, 'A');
  assert.equal(s[0].Status, 0);
  assert.equal(s[0].IDX_NO, 1);
});

// [P3 T1 M-2] 공통헤더가 조회행을 덮는다(순서 역전) — 조회행에 Status/WorkingTag 가 섞여 와도
// 서버 강제값이 이긴다. 현재는 조회 SP 응답과 공통헤더 6열의 교집합이 0이라 동작 변화가 없지만,
// 순서 자체로 미래의 동명 컬럼 유입을 영구 차단한다(cpw2-P2-final-review.md §B M-2).
test('M-2 공통헤더가 조회행을 덮는다(순서 역전) — 조회행에 Status/WorkingTag 가 섞여 와도 서버 강제값이 이긴다', () => {
  const rows = serialRowsFromQuery([{ Sort: 0, ItemNo: 'X#0001', Status: 9, WorkingTag: 'U', Result: 'junk' }]);
  assert.equal(rows[0].Status, 0);
  assert.equal(rows[0].WorkingTag, 'A');
  assert.equal(rows[0].Result, '');
  assert.equal(rows[0].ItemNo, 'X#0001'); // 조회행 고유 컬럼은 보존
});

test('setMRow — 세트 헤더 1행 고정 필드', () => {
  assert.deepEqual(setMRow(20019999), { WorkingTag: 'A', Seq: 0, FactUnit: 2, ModelSeq: 20019999 });
});

test('setDRows — stdMap 결측 시 명확한 Error(추측 채번 금지)', () => {
  const itemsBySort = Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => [i, { ItemSeq: 1000 + i }])); // 9행(기종품번+공정품목8)
  assert.throws(() => setDRows(1, 999, itemsBySort, { S01: 1176 /* S02~S06 결측 */ }), /ProcTypeSeq 해석 실패/);
});

// [P3 T3 Step 1] stdMap 에 '1843'(또는 '683') 같은 리터럴 키를 실으면 그 값이 stdKey 리터럴을 덮는다 —
// `.71` 에 부재한 재사용 표준유형을 라이브러리 코드 변경 없이 데이터(stdMap)로 치환하기 위한 통로.
// stdMap 에 그 키가 없으면(기존 골든 테스트) 종전과 동일하게 리터럴(683/1843)을 그대로 쓴다.
test('setDRows — stdMap 오버라이드가 683/1843 리터럴 std_key도 덮는다(치환을 stdMap 단계로 승격)', () => {
  const itemsBySort = Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => [i, { ItemSeq: 1000 + i }])); // 9행(기종품번+공정품목8)
  const stdMap = { S01: 1176, S02: 1177, S03: 1178, S04: 1179, S05: 1180, S06: 1181, 1843: 1504 };
  const d = setDRows(1, 999, itemsBySort, stdMap);
  // SET_ORDER(9행): [S01, 683, S01, S02, S03, S04, S05, 1843, S06] — Sort=7(std_key='1843')만 오버라이드(1504),
  // Sort=1(std_key='683')은 stdMap에 '683' 키가 없으므로 리터럴 683 그대로. Sort=0 기종 품번은 S01(제관).
  assert.deepEqual(d.map((r) => r.ProcTypeSeq), [1176, 683, 1176, 1177, 1178, 1179, 1180, 1504, 1181]);
});

test('setDRows — stdMap 오버라이드가 없으면 683/1843 리터럴 그대로(기존 동작 불변, 운영 회귀 없음)', () => {
  const itemsBySort = Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => [i, { ItemSeq: 1000 + i }])); // 9행(기종품번+공정품목8)
  const stdMap = { S01: 1176, S02: 1177, S03: 1178, S04: 1179, S05: 1180, S06: 1181 }; // '1843' 키 없음
  const d = setDRows(1, 999, itemsBySort, stdMap);
  assert.deepEqual(d.map((r) => r.ProcTypeSeq), [1176, 683, 1176, 1177, 1178, 1179, 1180, 1843, 1181]); // Sort0=S01(제관)·Sort7=1843 리터럴
});

test('serialDeleteRows — WorkingTag=D·Status=0·ItemSeq 만 보유(N3 계약)', () => {
  const rows = serialDeleteRows([2001, 2002, 2003]);
  assert.deepEqual(rows, [
    { WorkingTag: 'D', Status: 0, ItemSeq: 2001 },
    { WorkingTag: 'D', Status: 0, ItemSeq: 2002 },
    { WorkingTag: 'D', Status: 0, ItemSeq: 2003 },
  ]);
});

test('serialDeleteRows — 빈 입력은 빈 배열', () => {
  assert.deepEqual(serialDeleteRows([]), []);
  assert.deepEqual(serialDeleteRows(undefined), []);
});

// 봉투 함정 확인(브리프 §3) — element-centric(`<k>v</k>`) + Status 가 행마다 명시된다.
// buildWriteEnvelope/_serializeRow(ksXmlWrite.mjs)가 기본값으로 Status:0을 강제하므로, 우리 행 빌더가
// Status 필드를 따로 싣지 않아도 최종 XML에는 항상 <Status>0</Status>이 찍힌다 — 이걸 텍스트로 고정한다.
test('봉투 — items 행은 element-centric 이고 각 행에 <Status>0</Status> 가 명시된다', () => {
  const items = itemRowsFor('CP56CXN-BOOM', 'CP56CXN', 20015358);
  const envelope = buildWriteEnvelope(items, CP_BOOM_FAB_CHAINS.items.blockName);
  assert.ok(envelope.startsWith('<ROOT>'));
  assert.ok(envelope.includes('<DataBlock1>'));
  assert.ok(envelope.includes(`<ItemNo>${items[0].ItemNo}</ItemNo>`), 'element-centric(<k>v</k>) 이어야 함');
  const statusCount = (envelope.match(/<Status>0<\/Status>/g) ?? []).length;
  assert.equal(statusCount, items.length, '행마다 <Status>0</Status> 가 명시되어야 함(SP #temp.Status NULL 방지)');
});

test('봉투 — serialsDelete 행(serialDeleteRows)도 각 행에 <Status>0</Status> 명시', () => {
  const rows = serialDeleteRows([2001, 2002]);
  const envelope = buildWriteEnvelope(rows, CP_BOOM_FAB_CHAINS.serialsDelete.blockName);
  const statusCount = (envelope.match(/<Status>0<\/Status>/g) ?? []).length;
  assert.equal(statusCount, rows.length);
  assert.ok(envelope.includes('<WorkingTag>D</WorkingTag>'));
});

// ---------------------------------------------------------------------------
// STD_NAMES_EXPECTED — 파이썬 정본과 실행시점 대조(단순 골든 복제가 아니라 두 정본의 드리프트 자체를 잡는다).
// [P3 T3 N-21] 결정론화 — 이 테스트는 두 가지 서로 다른 성격의 실패를 하나의 assert 로 섞고 있었다:
// ① "cross-check 를 아예 실행할 수 없음"(python 바이너리 부재, 형제 저장소 ksystem_cli 부재/경로 다름 —
//    환경 문제, 이 파일의 로직과 무관) ② "실행은 됐는데 두 정본 값이 다름"(진짜 드리프트, 반드시 fail).
// 브리프 §7의 "skip 대신 fail" 원칙은 ②에만 적용한다 — ①까지 fail 로 묶으면 CI 환경(python 미설치·
// frontend 단독 체크아웃 등)에서 이 파일과 무관한 이유로 상시 빨간불이 뜬다. PYTHON_BIN 환경변수로
// 인터프리터를 override 가능하게 하고(기본 'python'), execFileSync 에 timeout 을 걸어 무한 대기를 막는다.
//
// [P3 T3 리뷰 I-3, 2026-09-05 재정정] N-21 최초 조치가 반대 방향으로 재발했다 — execFileSync 의 *모든*
// 예외를 "실행 불가"로 묶어 skip 했는데, python -c 스크립트가 비-0 종료로 끝나는 가장 흔한 이유는
// 환경 문제가 아니라 **정본 드리프트 자체**다(std_rules.expected_std_names() 가 개명/삭제되면
// AttributeError, 모듈 구조가 바뀌면 ImportError — 둘 다 비-0 종료). 그 경우까지 skip 하면 이 테스트가
// 잡아야 할 "두 정본 드리프트"의 절반이 조용히 사라진다. classifyPythonExecError 가 진짜 환경 문제
// (ENOENT=바이너리 부재, e.killed=timeout)만 'env'로 판정하고, 그 밖의 비-0 종료(e.status 가 숫자인
// 경우 포함, 판별 불가한 경우도 fail-safe 로)는 'drift'로 판정해 throw 로 fail 시킨다.
// ---------------------------------------------------------------------------

/** execFileSync 예외를 'env'(스킵 대상 — 바이너리 부재/timeout)와 'drift'(fail 대상 — 그 외 모든 비-0
 * 종료, 판별 불가 포함 fail-safe)로 가른다. 순수 함수라 독립적으로 red-green 검증 가능(I-3). */
function classifyPythonExecError(e) {
  if (e?.code === 'ENOENT' || e?.killed === true) return 'env';
  return 'drift';
}

test('classifyPythonExecError — ENOENT(바이너리 부재)는 env(skip 대상)', () => {
  assert.equal(classifyPythonExecError({ code: 'ENOENT' }), 'env');
});

test('classifyPythonExecError — killed:true(timeout)는 env(skip 대상)', () => {
  assert.equal(classifyPythonExecError({ killed: true }), 'env');
});

test('classifyPythonExecError — 비-0 종료(e.status 숫자)는 drift(fail 대상) — 진짜 드리프트를 skip 으로 삼키지 않는다(N-21 재발 방지)', () => {
  assert.equal(classifyPythonExecError({ status: 1 }), 'drift');
});

test('classifyPythonExecError — code/killed 모두 없는 불명 케이스도 drift(fail-safe, 조용한 skip 방지)', () => {
  assert.equal(classifyPythonExecError({}), 'drift');
});

test('실제 실행: 비-0 종료 인터프리터는 classifyPythonExecError 가 drift 로 분류한다(red-green, python 설치 불필요 — node 자체를 가짜 인터프리터로 사용)', () => {
  let caught;
  try {
    execFileSync(process.execPath, ['-e', 'process.exit(1)'], { encoding: 'utf8', timeout: 5000 });
  } catch (e) {
    caught = e;
  }
  assert.ok(caught, '비-0 종료 프로세스는 execFileSync 에서 예외를 던져야 한다(전제 확인)');
  assert.equal(classifyPythonExecError(caught), 'drift',
    'ENOENT/killed 로 오분류되면 안 된다 — 구 버전 catch(N-21 이전)는 이런 케이스까지 skip 으로 삼켰다');
});

test('STD_NAMES_EXPECTED — 파이썬 std_rules.expected_std_names() 와 정확일치', (t) => {
  const toolsDir = path.resolve(__dirname, '..', '..', 'ksystem_cli', 'tools');
  const stdRulesPath = path.join(toolsDir, 'cp_boom_register', 'std_rules.py');
  if (!fs.existsSync(stdRulesPath)) {
    console.warn(`[skip] 형제 저장소(ksystem_cli) 또는 std_rules.py 부재 — 경로: ${stdRulesPath}`);
    t.skip(`ksystem_cli 형제 저장소 부재(${stdRulesPath})`);
    return;
  }
  const pythonBin = process.env.PYTHON_BIN || 'python';
  const script = [
    'import sys, json',
    `sys.path.insert(0, ${JSON.stringify(toolsDir)})`,
    'from cp_boom_register import std_rules',
    'print(json.dumps(std_rules.expected_std_names(), ensure_ascii=False))',
  ].join('\n');
  let out;
  try {
    out = execFileSync(pythonBin, ['-c', script], {
      encoding: 'utf8',
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
      timeout: 15000,
    });
  } catch (e) {
    // [P3 T3 리뷰 I-3] ENOENT(바이너리 없음)·timeout(e.killed)만 "실행 불가"(env) 범주로 skip 한다.
    // 그 밖의 비-0 종료(std_rules.py 의 AttributeError/ImportError 등 진짜 드리프트 의심)는 fail 시킨다
    // — 값 불일치(아래 assert.deepEqual)만이 아니라 "실행 자체가 드리프트로 깨진 경우"도 잡아야 한다.
    if (classifyPythonExecError(e) !== 'env') {
      throw new Error(`std_rules cross-check 실행 실패(드리프트 의심 — python 스크립트가 비-0 종료): ${e.stderr ?? e.message}`);
    }
    console.warn(`[skip] python 실행 불가(${pythonBin}): ${e.message}`);
    t.skip(`python 실행 불가: ${e.message}`);
    return;
  }
  const pythonNames = JSON.parse(out);
  assert.deepEqual(pythonNames, STD_NAMES_EXPECTED);
});

// ---------------------------------------------------------------------------
// 실행기 본체 — fake sql.Transaction/sql.Request 교체(bomHubMgmtWrite.test.mjs installFakeSqlDriver 동형).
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
    async rollback() {
      this.rolledBack = true;
      // [T4 리뷰 I-2] 롤백 실패 주입 지점 — ksXmlWrite.test.mjs installFakeSqlDriver 동형.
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

test('정상 커밋(items): Check→Save 2스텝·8파라미터·xmlFlags=2·PgmSeq=5921 바인딩 + commit', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.execQueue.push(
    { recordset: [{ Status: 0, ItemNo: 'CPPOP-CP56CXN-BOOM-0001' }] },
    { recordset: [{ Status: 0, ItemNo: 'CPPOP-CP56CXN-BOOM-0001', ItemSeq: 88001 }] },
  );
  try {
    const rows = itemRowsFor('CP56CXN-BOOM', 'CP56CXN', 20015358);
    const r = await execCpBoomChain({}, 'items', rows, 603);
    assert.equal(r.ok, true);
    assert.deepEqual(r.rows, [{ Status: 0, ItemNo: 'CPPOP-CP56CXN-BOOM-0001', ItemSeq: 88001 }]);
    assert.equal(driver.state.execCalls.length, 2);
    assert.equal(driver.state.execCalls[0].sp, '_SDAItemUploadCheck_WEB');
    assert.equal(driver.state.execCalls[1].sp, '_SDAItemUploadSave_WEB');
    for (const c of driver.state.execCalls) {
      assert.equal(c.xmlFlags, 2);
      assert.equal(c.pgmSeq, 5921);
      assert.equal(c.serviceSeq, 5199);
      assert.equal(c.companySeq, 1);
      assert.equal(c.languageSeq, 1);
      assert.equal(c.userSeq, 603);
      assert.equal(c.workingTag, '');
    }
    const tx = driver.state.txInstances[0];
    assert.equal(tx.committed, true);
    assert.equal(tx.rolledBack, false);
  } finally {
    driver.restore();
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

test('dryRun 은 Check→Save 실행 후 rollback, 커밋 없음(action=setM)', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.execQueue.push(
    { recordset: [{ Status: 0, Seq: 17 }] },
    { recordset: [{ Status: 0, Seq: 17 }] },
  );
  try {
    const r = await execCpBoomChain({}, 'setM', [setMRow(20019999)], 603, { dryRun: true });
    assert.equal(r.ok, true);
    assert.equal(r.dryRun, true);
    assert.deepEqual(r.stepRows, [
      { sp: 'EVDM_SPDProcItemAutoSetMCheck_WEB', rows: [{ Status: 0, Seq: 17 }] },
      { sp: 'EVDM_SPDProcItemAutoSetMSave_WEB', rows: [{ Status: 0, Seq: 17 }] },
    ]);
    assert.equal(driver.state.execCalls.length, 2, 'Check·Save 모두 실행되어야 함');
    const tx = driver.state.txInstances[0];
    assert.equal(tx.rolledBack, true);
    assert.equal(tx.committed, false, 'dryRun 은 절대 commit 하지 않는다');
  } finally {
    driver.restore();
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

test('Check Status≠0 → SP_REJECTED, Save 미호출, rollback', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.execQueue.push(
    { recordset: [{ Status: 1, Result: '중복된 품번입니다.' }] },
  );
  try {
    const rows = itemRowsFor('CP56CXN-BOOM', 'CP56CXN', 20015358);
    const r = await execCpBoomChain({}, 'items', rows, 603);
    assert.equal(r.ok, false);
    assert.equal(r.code, 'SP_REJECTED');
    assert.equal(r.message, '중복된 품번입니다.');
    assert.equal(driver.state.execCalls.length, 1, 'Check 실패 시 Save 는 호출되면 안 됨');
    const tx = driver.state.txInstances[0];
    assert.equal(tx.rolledBack, true);
    assert.equal(tx.committed, false);
  } finally {
    driver.restore();
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

test('serialsDelete: Status≠0 → rollback, 응답 rows 에 Deleted_* 컬럼 보존, ledger.note 에 rows 그대로 기록', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  const rejected = [{
    WorkingTag: 'D', DataSeq: 1, Status: 1, Result: '타 부모 BOM/자재 참조 2건', ItemSeq: 2001,
    Deleted_TPDROUItemProcMat_parent: 0, Deleted_TPDROUItemProcMat_child: 0,
    Deleted_TPDROUItemProcRev: 0, Deleted_TPDBOM_parent: 0, Deleted_TPDBOM_child: 0,
  }];
  driver.state.execQueue.push({ recordset: rejected });
  const notes = [];
  try {
    const rows = serialDeleteRows([2001]);
    const r = await execCpBoomChain({}, 'serialsDelete', rows, 603, { ledger: { record() {}, note: (o) => notes.push(o) } });
    assert.equal(r.ok, false);
    assert.equal(r.code, 'SP_REJECTED');
    assert.deepEqual(r.rows, rejected);
    assert.equal(driver.state.execCalls.length, 1, '단일 스텝');
    const tx = driver.state.txInstances[0];
    assert.equal(tx.rolledBack, true);
    assert.equal(notes.length, 1);
    assert.equal(notes[0].stage, 'serialsDelete');
    assert.equal(notes[0].code, 'SP_REJECTED');
    assert.deepEqual(notes[0].rows, rejected, '원장 note 에 거부 응답(Deleted_* 포함)이 그대로 실려야 함');
  } finally {
    driver.restore();
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

test('serialsDelete: 정상 커밋(Status=0, 17테이블분 Deleted_* 응답) → commit, ledger.record 호출', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  const okRows = [{
    WorkingTag: 'D', DataSeq: 1, Status: 0, Result: '', ItemSeq: 2001,
    Deleted_TDAItem: 1, Deleted_TDAItemClass: 1, Deleted_TPDBOM_parent: 0, Deleted_TPDBOM_child: 0,
  }];
  driver.state.execQueue.push({ recordset: okRows });
  const records = [];
  try {
    const rows = serialDeleteRows([2001]);
    const r = await execCpBoomChain({}, 'serialsDelete', rows, 603, { ledger: { record: (...a) => records.push(a), note() {} } });
    assert.equal(r.ok, true);
    assert.deepEqual(r.rows, okRows);
    const tx = driver.state.txInstances[0];
    assert.equal(tx.committed, true);
    assert.equal(tx.rolledBack, false);
    assert.equal(records.length, 1);
    assert.deepEqual(records[0], ['serialsDelete', okRows]);
  } finally {
    driver.restore();
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

test('성공 커밋 시 원장 record 호출(action, lastRows)', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.execQueue.push(
    { recordset: [{ Status: 0, Seq: 9 }] },
    { recordset: [{ Status: 0, Seq: 9, ItemSeq: 999 }] },
  );
  const records = [];
  const notes = [];
  try {
    const r = await execCpBoomChain({}, 'setM', [setMRow(20019999)], 603, {
      ledger: { record: (...a) => records.push(a), note: (o) => notes.push(o) },
    });
    assert.equal(r.ok, true);
    assert.equal(records.length, 1);
    assert.deepEqual(records[0], ['setM', [{ Status: 0, Seq: 9, ItemSeq: 999 }]]);
    assert.equal(notes.length, 0, '커밋 성공 경로는 note 를 호출하지 않는다');
  } finally {
    driver.restore();
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

test('비종결 단계 0행 → silent-success 대신 throw+rollback', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.execQueue.push({ recordset: [] }); // 1스텝(Check, 비종결) 0행
  try {
    const rows = itemRowsFor('CP56CXN-BOOM', 'CP56CXN', 20015358);
    await assert.rejects(
      () => execCpBoomChain({}, 'items', rows, 603),
      /0행 — 봉투 미적중 의심/,
    );
    assert.equal(driver.state.execCalls.length, 1);
    const tx = driver.state.txInstances[0];
    assert.equal(tx.rolledBack, true);
  } finally {
    driver.restore();
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

// [T4 리뷰 I-1] serialsDelete 는 단일 스텝이라 옛 가드("비종결 스텝만")로는 무방비였다 —
// 마지막(=유일한) 스텝의 0행이 그대로 커밋될 수 있었다. 전 스텝 가드로 확대된 뒤에는 여기서도 막힌다.
test('serialsDelete: 단일 스텝 0행 → silent-success 대신 throw+rollback(T4 리뷰 I-1)', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.execQueue.push({ recordset: [] }); // 유일 스텝(Delete)이 0행 — 봉투 미적중 의심
  try {
    const rows = serialDeleteRows([2001]);
    await assert.rejects(
      () => execCpBoomChain({}, 'serialsDelete', rows, 603),
      /0행 — 봉투 미적중 의심/,
    );
    assert.equal(driver.state.execCalls.length, 1);
    const tx = driver.state.txInstances[0];
    assert.equal(tx.rolledBack, true);
    assert.equal(tx.committed, false);
  } finally {
    driver.restore();
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

// [T4 리뷰 I-2] rollback 자체가 실패하는 상황 — R-30(ksXmlWrite.mjs) 이식 패턴을 이 도메인에서도 검증한다.
// SP_REJECTED 분기(자기삭제 3테이블이 이미 지워진 뒤 rollback으로만 원복되는 경로)에서 rollback이
// throw 하면: ① 거부 사유(SP_REJECTED, Deleted_* 포함 행)가 먼저 note 되고 ② rollback 실패도
// ROLLBACK_FAILED 로 note 된 뒤 ③ (반환이 아니라) throw 로 승격되어야 한다 — 호출자가 놓치면 안 된다.
test('serialsDelete: rollback 자체가 실패하면 note(SP_REJECTED)+note(ROLLBACK_FAILED) 후 throw(T4 리뷰 I-2)', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  const rejected = [{
    WorkingTag: 'D', DataSeq: 1, Status: 1, Result: '타 부모 BOM/자재 참조 2건', ItemSeq: 2001,
    Deleted_TPDROUItemProcMat_parent: 0,
  }];
  driver.state.execQueue.push({ recordset: rejected });
  driver.state.rollbackError = new Error('연결이 이미 끊김');
  const origError = console.error;
  const errors = [];
  console.error = (...a) => errors.push(a);
  const notes = [];
  try {
    const rows = serialDeleteRows([2001]);
    let caught;
    try {
      await execCpBoomChain({}, 'serialsDelete', rows, 603, { ledger: { record() {}, note: (o) => notes.push(o) } });
    } catch (e) { caught = e; }
    assert.ok(caught, 'rollback 실패는 throw 로 승격되어야 한다(반환값이 아니다)');
    assert.equal(caught.rollbackFailed, true);
    assert.equal(caught._cpBoomHandled, true, '바깥 catch(err)가 2차로 rollback·note 하지 않도록 표시되어야 한다');
    assert.match(caught.message, /rollback 실패/);
    assert.equal(notes.length, 2, 'SP_REJECTED note + ROLLBACK_FAILED note 둘 다 남아야 한다');
    assert.equal(notes[0].code, 'SP_REJECTED');
    assert.deepEqual(notes[0].rows, rejected, 'rollback 실패 전에 거부 사유(Deleted_* 포함)가 먼저 남아야 한다');
    assert.equal(notes[1].code, 'ROLLBACK_FAILED');
    assert.ok(
      errors.some((a) => String(a[0]).includes('ROLLBACK FAILED')),
      'rollback 실패는 console.error 로도 남아야 한다(삼키면 안 됨)',
    );
  } finally {
    console.error = origError;
    driver.restore();
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

test('serialsDelete: 무해한 rollback 실패("no transaction")는 note(ROLLBACK_FAILED)·console.error 를 남기지 않는다(T4 리뷰 I-2, benign)', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  const rejected = [{ WorkingTag: 'D', DataSeq: 1, Status: 1, Result: '거부', ItemSeq: 2001 }];
  driver.state.execQueue.push({ recordset: rejected });
  driver.state.rollbackError = new Error('No transaction is active on this connection.');
  const origError = console.error;
  const errors = [];
  console.error = (...a) => errors.push(a);
  const notes = [];
  try {
    const rows = serialDeleteRows([2001]);
    let caught;
    try {
      await execCpBoomChain({}, 'serialsDelete', rows, 603, { ledger: { record() {}, note: (o) => notes.push(o) } });
    } catch (e) { caught = e; }
    assert.ok(caught, '무해해도 throw 자체는 승격되어야 한다(안전 쪽으로)');
    assert.equal(notes.length, 1, 'SP_REJECTED note 만 남고 ROLLBACK_FAILED note 는 남지 않아야 한다');
    assert.equal(notes[0].code, 'SP_REJECTED');
    assert.equal(errors.length, 0, '무해한 rollback 실패는 console.error 소음을 만들면 안 된다');
  } finally {
    console.error = origError;
    driver.restore();
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

// ---------------------------------------------------------------------------
// assertStdMap — fake driver 로 _TPDProcType 조회를 스크립트한다.
// ---------------------------------------------------------------------------

test('assertStdMap — 이름 전부 일치하면 통과(무예외)', async () => {
  const driver = installFakeSqlDriver();
  for (const name of Object.values(STD_NAMES_EXPECTED)) {
    driver.state.queryQueue.push({ recordset: [{ ProcTypeName: name }] });
  }
  try {
    await assert.doesNotReject(() => assertStdMap({}, {
      S01: 1176, S02: 1177, S03: 1178, S04: 1179, S05: 1180, S06: 1181,
    }));
  } finally {
    driver.restore();
  }
});

test('assertStdMap — 이름 불일치(다른 DB 원장 혼동 의심) 시 Error', async () => {
  const driver = installFakeSqlDriver();
  driver.state.queryQueue.push({ recordset: [{ ProcTypeName: '엉뚱한 이름' }] });
  try {
    await assert.rejects(() => assertStdMap({}, { S01: 1176 }), /표준 유형 이름 불일치/);
  } finally {
    driver.restore();
  }
});

test('assertStdMap — stdMap 에 없는 키는 건너뛴다(호출자가 별도로 거부)', async () => {
  const driver = installFakeSqlDriver();
  try {
    await assert.doesNotReject(() => assertStdMap({}, {})); // 쿼리 큐가 비어도 통과해야 함(호출 자체가 없음)
    assert.equal(driver.state.queryCalls.length, 0);
  } finally {
    driver.restore();
  }
});

// ---------------------------------------------------------------------------
// [Step 0 재리뷰 Minor] 일반 catch(인프라 예외)에서 rollback도 실패하는 경로 —
// noteRollbackFailure의 반환값(benign)을 실제로 err.rollbackFailed에 반영하는지 검증한다.
// ---------------------------------------------------------------------------
test('인프라 예외(execute 자체 throw) 후 rollback도 실패하면 rollbackFailed=!benign(=true) + ROLLBACK_FAILED·ERROR note + throw', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.execQueue.push({ error: new Error('접속이 끊어졌습니다(인프라)') }); // Check 자체가 throw
  driver.state.rollbackError = new Error('연결이 이미 끊김'); // BENIGN_ROLLBACK_RE 패턴에 안 걸림(비benign)
  const origError = console.error;
  const errors = [];
  console.error = (...a) => errors.push(a);
  const notes = [];
  try {
    const rows = itemRowsFor('CP56CXN-BOOM', 'CP56CXN', 20015358);
    let caught;
    try {
      await execCpBoomChain({}, 'items', rows, 603, { ledger: { record() {}, note: (o) => notes.push(o) } });
    } catch (e) { caught = e; }
    assert.ok(caught, '인프라 예외는 rollback 실패 여부와 무관하게 throw 되어야 한다');
    assert.equal(caught.rollbackFailed, true, '비benign rollback 실패는 rollbackFailed=true 여야 한다(죽은 코드였던 benign 반환값이 실제로 반영됨)');
    assert.equal(notes.length, 2, 'ROLLBACK_FAILED note + ERROR note 둘 다 남아야 한다');
    assert.equal(notes[0].code, 'ROLLBACK_FAILED');
    assert.equal(notes[1].code, 'ERROR');
    assert.ok(
      errors.some((a) => String(a[0]).includes('ROLLBACK FAILED')),
      '비benign rollback 실패는 console.error 로 남아야 한다',
    );
  } finally {
    console.error = origError;
    driver.restore();
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

// ---------------------------------------------------------------------------
// execCpBoomChainSeq — T5 setCreate(setM→setD)/setDelete(setD→setM) 다단 실행기(최소 추가).
// ---------------------------------------------------------------------------
test('execCpBoomChainSeq — setM→setD 한 트랜잭션(rowsFn이 이전 스텝 Seq를 읽어 다음 rows를 만든다), 1회 commit', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.execQueue.push(
    { recordset: [{ Status: 0, Seq: 33 }] }, // setM Check
    { recordset: [{ Status: 0, Seq: 33 }] }, // setM Save
    { recordset: [{ Status: 0, Seq: 33, Serl: 1 }, { Status: 0, Seq: 33, Serl: 2 }] }, // setD Check
    { recordset: [{ Status: 0, Seq: 33, Serl: 1 }, { Status: 0, Seq: 33, Serl: 2 }] }, // setD Save
  );
  try {
    const steps = [
      { action: 'setM', rows: [setMRow(20019999)] },
      {
        action: 'setD',
        rowsFn: (prev) => {
          const seq = prev[0].Seq;
          return [0, 1].map((sort) => ({
            WorkingTag: 'A', Seq: seq, Serl: 0, Sort: sort, ItemSeq: 1001 + sort,
            AssetSeq: 4, UMItemClassS: 20019999, ProcTypeSeq: 683, ProcRev: '00', ProcRevName: '00', BOMRev: '00',
          }));
        },
      },
    ];
    const r = await execCpBoomChainSeq({}, steps, 603);
    assert.equal(r.ok, true);
    assert.equal(r.steps.length, 2);
    assert.equal(r.steps[0].action, 'setM');
    assert.equal(r.steps[1].action, 'setD');
    assert.deepEqual(r.rows, [{ Status: 0, Seq: 33, Serl: 1 }, { Status: 0, Seq: 33, Serl: 2 }]);
    assert.equal(driver.state.execCalls.length, 4, 'setM Check/Save + setD Check/Save = 4회');
    assert.equal(driver.state.execCalls[0].sp, 'EVDM_SPDProcItemAutoSetMCheck_WEB');
    assert.equal(driver.state.execCalls[2].sp, 'EVDM_SPDProcItemAutoSetDCheck_WEB');
    assert.equal(driver.state.txInstances.length, 1, '한 트랜잭션이어야 한다(스텝마다 새 tx 아님)');
    const tx = driver.state.txInstances[0];
    assert.equal(tx.committed, true);
    assert.equal(tx.rolledBack, false);
  } finally {
    driver.restore();
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

test('execCpBoomChainSeq — 두번째 체인(setD) SP_REJECTED 시 전체 tx rollback, 앞선 setM 도 커밋되지 않는다', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.execQueue.push(
    { recordset: [{ Status: 0, Seq: 40 }] }, // setM Check
    { recordset: [{ Status: 0, Seq: 40 }] }, // setM Save
    { recordset: [{ Status: 1, Result: '동일한 데이터가 존재합니다.' }] }, // setD Check — 거부
  );
  try {
    const steps = [
      { action: 'setM', rows: [setMRow(20019999)] },
      {
        action: 'setD',
        rowsFn: () => [{
          WorkingTag: 'A', Seq: 40, Serl: 0, Sort: 0, ItemSeq: 1001,
          AssetSeq: 4, UMItemClassS: 20019999, ProcTypeSeq: 683, ProcRev: '00', ProcRevName: '00', BOMRev: '00',
        }],
      },
    ];
    const r = await execCpBoomChainSeq({}, steps, 603);
    assert.equal(r.ok, false);
    assert.equal(r.code, 'SP_REJECTED');
    assert.equal(r.action, 'setD');
    assert.equal(driver.state.execCalls.length, 3, 'setM 2스텝 + setD Check(거부) = 3회, setD Save 는 호출 안 됨');
    assert.equal(driver.state.txInstances.length, 1);
    const tx = driver.state.txInstances[0];
    assert.equal(tx.rolledBack, true);
    assert.equal(tx.committed, false, 'setM 부분도 커밋되면 안 된다(한 트랜잭션)');
  } finally {
    driver.restore();
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

// [T5 리뷰 I-2] execCpBoomChainSeq 의 dryRun 전체 rollback·1스텝 실패 rollback 은 브리프 판정축 3 이
// 요구하는 실증 테스트다 — 기존엔 execSeq 를 스텁으로 가린 API 테스트(dryRun:true 전달만 확인)뿐이었고,
// 실행기 본체(dryRun 이면 반드시 rollback·commit 0회)를 실제로 검증하는 테스트가 없었다.
test('execCpBoomChainSeq — dryRun:true 는 2스텝 성공 후 rollback 1회·commit 0회·{ok:true,dryRun:true}', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.execQueue.push(
    { recordset: [{ Status: 0, Seq: 33 }] }, // setM Check
    { recordset: [{ Status: 0, Seq: 33 }] }, // setM Save
    { recordset: [{ Status: 0, Seq: 33, Serl: 1 }, { Status: 0, Seq: 33, Serl: 2 }] }, // setD Check
    { recordset: [{ Status: 0, Seq: 33, Serl: 1 }, { Status: 0, Seq: 33, Serl: 2 }] }, // setD Save
  );
  try {
    const steps = [
      { action: 'setM', rows: [setMRow(20019999)] },
      {
        action: 'setD',
        rowsFn: (prev) => {
          const seq = prev[0].Seq;
          return [0, 1].map((sort) => ({
            WorkingTag: 'A', Seq: seq, Serl: 0, Sort: sort, ItemSeq: 1001 + sort,
            AssetSeq: 4, UMItemClassS: 20019999, ProcTypeSeq: 683, ProcRev: '00', ProcRevName: '00', BOMRev: '00',
          }));
        },
      },
    ];
    const r = await execCpBoomChainSeq({}, steps, 603, { dryRun: true });
    assert.equal(r.ok, true);
    assert.equal(r.dryRun, true);
    assert.equal(r.steps.length, 2);
    assert.equal(driver.state.execCalls.length, 4, 'setM/setD 의 Check·Save 모두 실행된 뒤에 rollback 해야 함');
    assert.equal(driver.state.txInstances.length, 1);
    const tx = driver.state.txInstances[0];
    assert.equal(tx.rolledBack, true);
    assert.equal(tx.committed, false, 'dryRun 은 절대 commit 하지 않는다');
  } finally {
    driver.restore();
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

test('execCpBoomChainSeq — 첫 체인(setM) SP_REJECTED 시 즉시 rollback, 두번째 스텝(setD)은 전혀 호출되지 않는다', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.execQueue.push(
    { recordset: [{ Status: 1, Result: '이미 등록된 세트가 있습니다.' }] }, // setM Check — 거부
  );
  try {
    const steps = [
      { action: 'setM', rows: [setMRow(20019999)] },
      {
        action: 'setD',
        rowsFn: () => { throw new Error('setD rowsFn 은 호출되면 안 됨(setM 이 이미 거부됨)'); },
      },
    ];
    const r = await execCpBoomChainSeq({}, steps, 603);
    assert.equal(r.ok, false);
    assert.equal(r.code, 'SP_REJECTED');
    assert.equal(r.action, 'setM');
    assert.equal(driver.state.execCalls.length, 1, 'setM Check 거부 시 Save·setD 는 전혀 호출되면 안 됨');
    assert.equal(driver.state.txInstances.length, 1);
    const tx = driver.state.txInstances[0];
    assert.equal(tx.rolledBack, true);
    assert.equal(tx.committed, false);
  } finally {
    driver.restore();
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

// [P3 T1 N-20] validateSeqEntry(트랜잭션 진입 전 공통 검증)의 실패 4분기 — 추출 이전부터의 기존
// 테스트 공백을 해소한다(cpw2-P2-final-review.md §B N-20). 게이트 ON 상태에서 steps 자체의 구조
// 결함만 검증하므로 DB 접촉 없이 전부 { ok:false }를 반환해야 한다.
test('N-20 validateSeqEntry 실패 4분기', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  try {
    for (const bad of [
      [{ rows: [{}] }],                                  // action 없음
      [{ action: 'setM' }],                              // rows/rowsFn 둘 다 없음
      [{ action: 'nope', rows: [{}] }],                  // 미등록 action
      [{ action: 'setM', rows: [] }],                    // 빈 rows
    ]) {
      const r = await execCpBoomChainSeq({}, bad, 603, {});
      assert.equal(r.ok, false, JSON.stringify(bad));
    }
  } finally {
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

// [P3 T1 I-1] M-5 회귀 잠금 — 선례 bomHubMgmtWrite.test.mjs:413(I7-h) 복제. 커밋 경로 응답에는
// stepRows 필드 자체가 없어야 한다(dryRun 전용). `tail.dryRun ?` 분기를 되돌리면 이 테스트가 깨진다.
test('I-1 커밋 경로 응답에는 stepRows 가 없다(단일 체인) — dryRun 전용 계약', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.execQueue.push(
    { recordset: [{ Status: 0, Seq: 17 }] },
    { recordset: [{ Status: 0, Seq: 17 }] },
  );
  try {
    const r = await execCpBoomChain({}, 'setM', [setMRow(20019999)], 603, {});
    assert.equal(r.ok, true);
    assert.equal(r.dryRun, undefined);
    assert.equal(Object.hasOwn(r, 'stepRows'), false, '커밋 경로 응답에는 stepRows 필드 자체가 없어야 함');
    assert.ok(Array.isArray(r.rows), 'rows 는 남는다');
    assert.equal(driver.state.txInstances[0].committed, true);
  } finally {
    driver.restore();
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});

test('I-1 커밋 경로 응답에는 steps[].stepRows 가 없다(다단 체인)', async () => {
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  const driver = installFakeSqlDriver();
  driver.state.execQueue.push(
    { recordset: [{ Status: 0, Seq: 17 }] },
    { recordset: [{ Status: 0, Seq: 17 }] },
  );
  try {
    const r = await execCpBoomChainSeq({}, [{ action: 'setM', rows: [setMRow(20019999)] }], 603, {});
    assert.equal(r.ok, true);
    assert.equal(r.dryRun, undefined);
    assert.equal(Object.hasOwn(r.steps[0], 'stepRows'), false, '커밋 경로 steps 에는 stepRows 가 없어야 함');
    assert.ok(Array.isArray(r.steps[0].rows));
  } finally {
    driver.restore();
    delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  }
});
