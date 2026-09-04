// frontend/lib/cpBoomFabLedger.test.mjs — 실행: cd frontend && node --test lib/cpBoomFabLedger.test.mjs
// T4 리뷰 I-4: cpBoomFabLedger.mjs 구현 자체를 검증하는 테스트가 0건이었다(cpBoomFabWrite.test.mjs 30건은
// 전부 { record(){}, note(){} } 스텁만 넘겨 실행기 쪽만 봤다). 여기서 open/record/note 형식·readLedger
// 관용 파서·CP_BOOM_FAB_LEDGER_DIR 우선순위를 실제로 왕복시켜 확인한다(브리프 §Interfaces 계약).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openLedger, readLedger } from './cpBoomFabLedger.mjs';

function mkTmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'cp-boom-fab-ledger-test-'));
}

test('openLedger: open 이벤트가 즉시 1행 기록되고 target/db/ts 형식을 갖춘다', () => {
  const dir = mkTmpDir();
  try {
    const ledger = openLedger(dir, 'CP56CXN-BOOM', 'ERP-DB-MAIN/EVDM');
    const rows = readLedger(ledger.path);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].event, 'open');
    assert.equal(rows[0].target, 'CP56CXN-BOOM');
    assert.equal(rows[0].db, 'ERP-DB-MAIN/EVDM');
    assert.ok(!Number.isNaN(Date.parse(rows[0].ts)), 'ts는 파싱 가능한 ISO 문자열이어야 함');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('openLedger: 파일명이 ledger_cp-boom-fab_<target>_<stamp>.jsonl 규칙을 따른다', () => {
  const dir = mkTmpDir();
  try {
    const ledger = openLedger(dir, 'CP56CXN-BOOM', 'ERP-DB-MAIN/EVDM');
    const base = path.basename(ledger.path);
    assert.match(base, /^ledger_cp-boom-fab_CP56CXN-BOOM_.+\.jsonl$/);
    assert.ok(fs.existsSync(ledger.path));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('openLedger: 디렉터리가 없으면 생성한다(mkdirSync recursive)', () => {
  const parent = mkTmpDir();
  const nested = path.join(parent, 'a', 'b', 'c');
  try {
    assert.equal(fs.existsSync(nested), false);
    const ledger = openLedger(nested, 'X', 'db');
    assert.ok(fs.existsSync(nested));
    assert.ok(fs.existsSync(ledger.path));
  } finally {
    fs.rmSync(parent, { recursive: true, force: true });
  }
});

test('record(stage, rows, extra): {event:"save", stage, rows, ts, ...extra} 형식으로 append된다', () => {
  const dir = mkTmpDir();
  try {
    const ledger = openLedger(dir, 'CP56CXN-BOOM', 'ERP-DB-MAIN/EVDM');
    ledger.record('items', [{ Status: 0, ItemNo: 'X' }], { userSeq: 603 });
    const rows = readLedger(ledger.path);
    assert.equal(rows.length, 2); // open + save
    const saved = rows[1];
    assert.equal(saved.event, 'save');
    assert.equal(saved.stage, 'items');
    assert.deepEqual(saved.rows, [{ Status: 0, ItemNo: 'X' }]);
    assert.equal(saved.userSeq, 603);
    assert.ok(!Number.isNaN(Date.parse(saved.ts)));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('record: extra 생략 시에도 정상 동작한다(기본값 {})', () => {
  const dir = mkTmpDir();
  try {
    const ledger = openLedger(dir, 'X', 'db');
    ledger.record('setM', [{ Seq: 1 }]);
    const rows = readLedger(ledger.path);
    assert.equal(rows[1].stage, 'setM');
    assert.deepEqual(rows[1].rows, [{ Seq: 1 }]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('note(obj): {event:"note", ts, ...obj} 형식으로 append된다(execCpBoomChain의 note({stage,dryRun,code,...}) 계약)', () => {
  const dir = mkTmpDir();
  try {
    const ledger = openLedger(dir, 'X', 'db');
    ledger.note({ stage: 'serialsDelete', dryRun: false, code: 'SP_REJECTED', rows: [{ Status: 1 }] });
    const rows = readLedger(ledger.path);
    const noted = rows[1];
    assert.equal(noted.event, 'note');
    assert.equal(noted.stage, 'serialsDelete');
    assert.equal(noted.dryRun, false);
    assert.equal(noted.code, 'SP_REJECTED');
    assert.deepEqual(noted.rows, [{ Status: 1 }]);
    assert.ok(!Number.isNaN(Date.parse(noted.ts)));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('record/note 여러 건이 순서대로 append되고 open 이벤트를 덮어쓰지 않는다', () => {
  const dir = mkTmpDir();
  try {
    const ledger = openLedger(dir, 'X', 'db');
    ledger.note({ stage: 'items', dryRun: true, code: 'OK' });
    ledger.record('setM', [{ Seq: 1 }]);
    ledger.note({ stage: 'setD', dryRun: false, code: 'GATE_OFF' });
    const rows = readLedger(ledger.path);
    assert.deepEqual(rows.map((r) => r.event), ['open', 'note', 'save', 'note']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// readLedger — 관용 파서(손상행 skip이 아니라 {parseError:true, raw} 로 보존, 전체 실패시키지 않음)
// ---------------------------------------------------------------------------

test('readLedger: 손상된 행은 {parseError:true, raw}로 남고 나머지 행은 정상 파싱된다', () => {
  const dir = mkTmpDir();
  try {
    const ledger = openLedger(dir, 'X', 'db');
    ledger.record('items', [{ Status: 0 }]);
    fs.appendFileSync(ledger.path, '{이건 유효한 JSON이 아님\n');
    ledger.note({ stage: 'setM', dryRun: false, code: 'OK' });
    const rows = readLedger(ledger.path);
    assert.equal(rows.length, 4); // open, save, 손상행, note
    assert.equal(rows[0].event, 'open');
    assert.equal(rows[1].event, 'save');
    assert.equal(rows[2].parseError, true);
    assert.equal(rows[2].raw, '{이건 유효한 JSON이 아님');
    assert.equal(rows[3].event, 'note');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('readLedger: 빈 줄(공백 포함)은 건너뛴다', () => {
  const dir = mkTmpDir();
  try {
    const ledger = openLedger(dir, 'X', 'db');
    fs.appendFileSync(ledger.path, '\n   \n\n');
    ledger.record('items', [{ Status: 0 }]);
    const rows = readLedger(ledger.path);
    assert.equal(rows.length, 2); // open, save — 빈 줄 3개는 제외
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('readLedger: 잘린(truncated) 마지막 행도 나머지 행을 통째로 실패시키지 않는다', () => {
  const dir = mkTmpDir();
  try {
    const ledger = openLedger(dir, 'X', 'db');
    ledger.record('items', [{ Status: 0 }]);
    fs.appendFileSync(ledger.path, '{"event":"save","stage":"setM","rows":[{"Se'); // 개행 없이 잘림
    const rows = readLedger(ledger.path);
    assert.equal(rows.length, 3);
    assert.equal(rows[0].event, 'open');
    assert.equal(rows[1].event, 'save');
    assert.equal(rows[2].parseError, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// CP_BOOM_FAB_LEDGER_DIR 환경변수 우선순위
// ---------------------------------------------------------------------------

test('openLedger: dir이 null/undefined면 CP_BOOM_FAB_LEDGER_DIR 환경변수 경로를 쓴다', () => {
  const envDir = mkTmpDir();
  const prev = process.env.CP_BOOM_FAB_LEDGER_DIR;
  process.env.CP_BOOM_FAB_LEDGER_DIR = envDir;
  try {
    const ledger = openLedger(undefined, 'X', 'db');
    assert.ok(ledger.path.startsWith(envDir), `${ledger.path} 가 ${envDir} 아래여야 함`);
    assert.ok(fs.existsSync(ledger.path));

    const ledger2 = openLedger(null, 'Y', 'db');
    assert.ok(ledger2.path.startsWith(envDir));
  } finally {
    if (prev === undefined) delete process.env.CP_BOOM_FAB_LEDGER_DIR;
    else process.env.CP_BOOM_FAB_LEDGER_DIR = prev;
    fs.rmSync(envDir, { recursive: true, force: true });
  }
});

test('openLedger: 명시적 dir 인자가 CP_BOOM_FAB_LEDGER_DIR 환경변수보다 우선한다', () => {
  const envDir = mkTmpDir();
  const explicitDir = mkTmpDir();
  const prev = process.env.CP_BOOM_FAB_LEDGER_DIR;
  process.env.CP_BOOM_FAB_LEDGER_DIR = envDir;
  try {
    const ledger = openLedger(explicitDir, 'X', 'db');
    assert.ok(ledger.path.startsWith(explicitDir), '명시적 dir이 env보다 우선해야 함');
    assert.equal(fs.readdirSync(envDir).length, 0, 'env 디렉터리에는 아무것도 안 생겨야 함');
  } finally {
    if (prev === undefined) delete process.env.CP_BOOM_FAB_LEDGER_DIR;
    else process.env.CP_BOOM_FAB_LEDGER_DIR = prev;
    fs.rmSync(envDir, { recursive: true, force: true });
    fs.rmSync(explicitDir, { recursive: true, force: true });
  }
});
