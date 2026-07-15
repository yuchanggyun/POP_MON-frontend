// node:test — 실행: cd frontend && node --test lib/mrpSimLog.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import {
  isSimLogWriteEnabled, toSnapshotRow, buildInsertSimLog, buildCleanupTemp,
  buildListSimLogs, buildGetSimLog, buildPatchSimLog, buildDeleteSimLog,
} from './mrpSimLog.mjs';

const ROWS = [
  { ItemNo: 'A-1', ItemName: '자재1', OrderQty: 2, OrderPlanQty: 2, StkQty: 0, InQty: 0, OutQty: 0, AtpQty: 0, PoQty: 2 },
  { ItemNo: 'B-2', ItemName: '자재2', OrderQty: 1, OrderPlanQty: 1, StkQty: 5, InQty: 0, OutQty: 0, AtpQty: 5, PoQty: 0 },
];
const INPUT = {
  bizUnit: 2, specSeq: 2002041, specName: '사다리차',
  orders: [{ orderInfoSeq: 37, serialNo: '1006-1', modelName: 'ERL33C', qty: 1 }],
  rows: ROWS,
  calcMode: 1,
};

test('게이트 — 미설정 false / true·1만 허용', () => {
  delete process.env.MRP_SIMLOG_WRITE_ENABLED;
  assert.equal(isSimLogWriteEnabled(), false);
  process.env.MRP_SIMLOG_WRITE_ENABLED = 'true';
  assert.equal(isSimLogWriteEnabled(), true);
  process.env.MRP_SIMLOG_WRITE_ENABLED = '1';
  assert.equal(isSimLogWriteEnabled(), true);
  process.env.MRP_SIMLOG_WRITE_ENABLED = 'false';
  assert.equal(isSimLogWriteEnabled(), false);
  delete process.env.MRP_SIMLOG_WRITE_ENABLED;
});

test('toSnapshotRow — 요약 계산 + JSON 직렬화 + 원본 불변', () => {
  const r = toSnapshotRow(INPUT);
  assert.equal(r.OrderCount, 1);
  assert.equal(r.MaterialCount, 2);
  assert.equal(r.PoNeedCount, 1);           // PoQty>0 자재 수
  assert.equal(r.PoQtySum, 2);
  assert.deepEqual(JSON.parse(r.OrdersJson), INPUT.orders);
  assert.equal(JSON.parse(r.ResultJson).length, 2);
  assert.equal(r.SpecName, '사다리차');
  assert.equal(INPUT.rows.length, 2);       // 입력 불변
});

test('toSnapshotRow — specName 100자·문자열 강제, 0행 허용', () => {
  const r = toSnapshotRow({ ...INPUT, specName: 'x'.repeat(300), rows: [] });
  assert.equal(r.SpecName.length, 100);
  assert.equal(r.MaterialCount, 0);
  assert.equal(r.PoQtySum, 0);
});

test('buildInsertSimLog — INSERT 대상 테이블·SCOPE_IDENTITY·파라미터화', () => {
  const { text, inputs } = buildInsertSimLog(toSnapshotRow(INPUT));
  assert.match(text, /INSERT INTO EVDM_TPDBomHubMRPSimLog/);
  assert.match(text, /SCOPE_IDENTITY\(\)/);
  assert.ok(!text.includes('사다리차'));    // 값은 전부 @param
  assert.ok(inputs.find((i) => i.name === 'ResultJson'));
});

test('buildCleanupTemp — 임시분만·7일·최근30건 유지', () => {
  const { text } = buildCleanupTemp();
  assert.match(text, /DELETE FROM EVDM_TPDBomHubMRPSimLog/);
  assert.match(text, /Archived\s*=\s*'0'/);
  assert.match(text, /DATEADD\(DAY,\s*-7/);
  assert.match(text, /TOP 30/);
  assert.ok(!/Archived\s*=\s*'1'/.test(text));
});

test('buildListSimLogs — ResultJson 제외·TOP(@Limit)·필터 0=전체', () => {
  const { text, inputs } = buildListSimLogs({ bizUnit: 0, specSeq: 0, limit: 50 });
  assert.ok(!text.includes('ResultJson'));
  assert.match(text, /TOP \(@Limit\)/);
  assert.match(text, /ORDER BY RunDate DESC, SimLogSeq DESC/);
  assert.equal(inputs.find((i) => i.name === 'Limit').value, 50);
});

test('buildPatchSimLog — 부분 갱신·archived 검증·memo 200자 절단', () => {
  const a = buildPatchSimLog(5, { archived: '1' });
  assert.match(a.text, /SET Archived=@Archived/);
  assert.ok(!a.text.includes('Memo'));
  const b = buildPatchSimLog(5, { memo: 'm'.repeat(300) });
  assert.equal(b.inputs.find((i) => i.name === 'Memo').value.length, 200);
  assert.throws(() => buildPatchSimLog(5, { archived: 'x' }), /archived/);
  assert.throws(() => buildPatchSimLog(5, {}), /갱신할 필드/);
  assert.throws(() => buildPatchSimLog(0, { archived: '1' }), /id/);
});

test('buildPatchSimLog — memo:null은 DB NULL(메모 지우기)', () => {
  const p = buildPatchSimLog(5, { memo: null });
  assert.equal(p.inputs.find((i) => i.name === 'Memo').value, null);
});

test('buildGetSimLog/buildDeleteSimLog — id 정수 가드', () => {
  assert.match(buildGetSimLog(7).text, /WHERE SimLogSeq=@Id/);
  assert.match(buildDeleteSimLog(7).text, /DELETE FROM EVDM_TPDBomHubMRPSimLog WHERE SimLogSeq=@Id/);
  assert.throws(() => buildGetSimLog(-1), /id/);
});

test('toSnapshotRow — CalcMode 저장(1|2, 기본 1)', () => {
  const r1 = toSnapshotRow({ ...INPUT, calcMode: 2 });
  assert.equal(r1.CalcMode, '2');
  const r2 = toSnapshotRow({ ...INPUT });          // calcMode 생략
  assert.equal(r2.CalcMode, '1');
  const r3 = toSnapshotRow({ ...INPUT, calcMode: 9 }); // 그 외 → 1
  assert.equal(r3.CalcMode, '1');
});

test('buildInsertSimLog — CalcMode 컬럼·파라미터', () => {
  const { text, inputs } = buildInsertSimLog(toSnapshotRow({ ...INPUT, calcMode: 2 }));
  assert.match(text, /CalcMode/);
  assert.equal(inputs.find((i) => i.name === 'CalcMode').value, '2');
});

test('buildListSimLogs / buildGetSimLog — CalcMode SELECT 포함', () => {
  assert.match(buildListSimLogs({}).text, /CalcMode/);
  assert.match(buildGetSimLog(7).text, /CalcMode/);
});
