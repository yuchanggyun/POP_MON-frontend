import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from './ospWorkLog.mjs';

test('sessionStatus: EndTime 유무로 상태', () => {
  assert.equal(L.sessionStatus({ EndTime: null }), 'active');
  assert.equal(L.sessionStatus({ EndTime: '2026-07-13T10:00:00' }), 'done');
});

test('durationMinutes: 정상/역순/누락', () => {
  assert.equal(L.durationMinutes('2026-07-13T10:00:00', '2026-07-13T10:30:00'), 30);
  assert.equal(L.durationMinutes('2026-07-13T10:30:00', '2026-07-13T10:00:00'), null);
  assert.equal(L.durationMinutes('2026-07-13T10:00:00', null), null);
});

test('validateStart: 필수/범위', () => {
  assert.deepEqual(L.validateStart({ planNo: 'AT1', proc: 256, qty: 5 }), []);
  assert.ok(L.validateStart({ planNo: '', proc: 999, qty: 0 }).length >= 1);
});

test('validateTimeOrder: 종료<시작 이면 오류', () => {
  assert.equal(L.validateTimeOrder('2026-07-13T10:00', '2026-07-13T11:00').length, 0);
  assert.equal(L.validateTimeOrder('2026-07-13T11:00', '2026-07-13T10:00').length, 1);
});

test('aggregateActive: (wanNo|proc)별 진행중 카운트', () => {
  const rows = [
    { WanNo: 'B032-1001J', ProcSeq: 257, EndTime: null, StartTime: '2026-07-13T09:00' },
    { WanNo: 'B032-1001J', ProcSeq: 257, EndTime: null, StartTime: '2026-07-13T10:00' },
    { WanNo: 'B032-1001J', ProcSeq: 258, EndTime: null, StartTime: '2026-07-13T08:00' },
  ];
  const agg = L.aggregateActive(rows);
  assert.equal(agg['B032-1001J|257'].activeCount, 2);
  assert.equal(agg['B032-1001J|257'].lastStart, '2026-07-13T10:00');
  assert.equal(agg['B032-1001J|258'].activeCount, 1);
});

test('buildStartInsert: 파라미터화 구조', () => {
  const { text, inputs } = L.buildStartInsert({ planNo: 'AT1', proc: 257, qty: 5, startTime: '2026-07-13T10:00' });
  assert.match(text, /INSERT INTO EVDM_TPDOSPWorkLog/);
  assert.match(text, /OUTPUT INSERTED\.LogSeq/);
  assert.ok(!/AT1/.test(text)); // 값이 SQL 본문에 박히지 않음(파라미터화)
  const names = inputs.map(i => i.name);
  assert.ok(names.includes('ProdPlanNo') && names.includes('Qty') && names.includes('StartTime'));
});

test('buildEndUpdate: 진행중만 종료 + 파라미터화', () => {
  const { text, inputs } = L.buildEndUpdate({ logSeq: 7, endTime: '2026-07-13T11:00' });
  assert.match(text, /UPDATE EVDM_TPDOSPWorkLog SET EndTime=@EndTime WHERE LogSeq=@LogSeq AND EndTime IS NULL/);
  assert.equal(inputs.find(i => i.name === 'LogSeq').value, 7);
});

test('isWriteEnabled: 기본 OFF', () => {
  delete process.env.OSP_WORKLOG_WRITE_ENABLED;
  assert.equal(L.isWriteEnabled(), false);
  process.env.OSP_WORKLOG_WRITE_ENABLED = 'true';
  assert.equal(L.isWriteEnabled(), true);
  delete process.env.OSP_WORKLOG_WRITE_ENABLED;
});

test('startSession: 게이트 OFF면 실제 쓰기 없이 gated 응답', async () => {
  delete process.env.OSP_WORKLOG_WRITE_ENABLED;
  const r = await L.startSession({ planNo: 'AT1', proc: 257, qty: 5, startTime: '2026-07-13T10:00' });
  assert.equal(r.ok, false);
  assert.equal(r.gated, true);
});

test('startSession: 게이트 ON이라도 검증 실패면 error(쓰기 전 차단)', async () => {
  process.env.OSP_WORKLOG_WRITE_ENABLED = 'true';
  const r = await L.startSession({ planNo: '', proc: 999, qty: 0, startTime: '2026-07-13T10:00' });
  assert.equal(r.ok, false);
  assert.ok(r.error && !r.gated);
  delete process.env.OSP_WORKLOG_WRITE_ENABLED;
});

test('updateSession: 게이트 ON + 변경필드 없으면 error(빈 SET 방지)', async () => {
  process.env.OSP_WORKLOG_WRITE_ENABLED = 'true';
  const r = await L.updateSession({ logSeq: 5 });
  assert.equal(r.ok, false);
  assert.ok(r.error && !r.gated);
  delete process.env.OSP_WORKLOG_WRITE_ENABLED;
});

test('buildStartInsert: CustSeq 컬럼·입력 포함', () => {
  const q = L.buildStartInsert({ planNo: 'P1', proc: 256, qty: 3, startTime: '2026-07-14T09:00:00', custSeq: 50886 });
  assert.match(q.text, /CustSeq/);
  assert.match(q.text, /@CustSeq/);
  assert.equal(q.inputs.find(i => i.name === 'CustSeq').value, 50886);
});

test('buildStartInsert: custSeq 미지정 → NULL', () => {
  const q = L.buildStartInsert({ planNo: 'P1', proc: 256, qty: 3, startTime: '2026-07-14T09:00:00' });
  assert.equal(q.inputs.find(i => i.name === 'CustSeq').value, null);
});

test('신규 함수 export 존재 (DB 함수는 Task8 라이브 검증)', () => {
  assert.equal(typeof L.getWorklistStats, 'function');
  assert.equal(typeof L.getSessionsDetail, 'function');
  assert.equal(typeof L.pauseSession, 'function');
  assert.equal(typeof L.resumeSession, 'function');
});
