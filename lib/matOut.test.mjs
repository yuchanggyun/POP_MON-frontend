// frontend/lib/matOut.test.mjs — 자재출고 조회 데이터 레이어 단위 테스트
// 실행: node --test lib/matOut.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import {
  FIELD_SPEC, COLUMNS, MAX_ROWS, buildFields, projectRows, sumColumns, trimValue,
} from './matOut.mjs';
import { SP_WHITELIST } from './ksXml.mjs';

test('3종 SP가 모두 화이트리스트에 등록돼 있다(읽기 가드 통과 조건)', () => {
  for (const kind of Object.keys(FIELD_SPEC)) {
    const sp = FIELD_SPEC[kind].sp;
    assert.ok(SP_WHITELIST[sp], `${sp} 미등록`);
    assert.strictEqual(SP_WHITELIST[sp].block, 'DataBlock1', `${sp} 블록 불일치`);
  }
});

test('봉투 계약(ServiceSeq/PgmSeq)이 체인 실측값과 일치한다', () => {
  assert.deepStrictEqual(
    { s: SP_WHITELIST._SPDMMOutReqListQuery.serviceSeq, p: SP_WHITELIST._SPDMMOutReqListQuery.pgmSeq },
    { s: 4594, p: 5369 });
  assert.deepStrictEqual(
    { s: SP_WHITELIST._SPDMMOutReqItemListQuery.serviceSeq, p: SP_WHITELIST._SPDMMOutReqItemListQuery.pgmSeq },
    { s: 3027, p: 1037 });
  assert.deepStrictEqual(
    { s: SP_WHITELIST._SPDMMOutProcItemListQuery.serviceSeq, p: SP_WHITELIST._SPDMMOutProcItemListQuery.pgmSeq },
    { s: 3083, p: 1039 });
});

test('buildFields: 기간은 YYYYMMDD 필수 — 누락/형식오류는 거부', () => {
  assert.throws(() => buildFields('reqList', {}), /YYYYMMDD/);
  assert.throws(() => buildFields('reqList', { ReqDate: '2024-10-01', ReqDateTo: '20250228' }), /YYYYMMDD/);
  assert.throws(() => buildFields('reqList', { ReqDate: '20241001' }), /YYYYMMDD/);
});

test('buildFields: 역전 기간 거부', () => {
  assert.throws(
    () => buildFields('reqList', { ReqDate: '20250228', ReqDateTo: '20241001' }),
    /늦습니다/);
});

test('buildFields: 화이트리스트 밖 키는 봉투에 실리지 않는다(임의 필드 주입 차단)', () => {
  const f = buildFields('reqList', {
    ReqDate: '20241001', ReqDateTo: '20250228',
    OutReqNo: '202410180007',
    DROP: 'TABLE', xmlDocument: '<ROOT/>', CompanySeq: '9',
  });
  assert.deepStrictEqual(f, { ReqDate: '20241001', ReqDateTo: '20250228', OutReqNo: '202410180007' });
});

test('buildFields: 빈 문자열 조건은 제외되고, int 0은 전체로 간주해 생략된다', () => {
  const f = buildFields('reqItemList', {
    ReqDate: '20241001', ReqDateTo: '20250228', ItemName: '   ', UseType: '0', FactUnit: '3',
  });
  assert.deepStrictEqual(f, { ReqDate: '20241001', ReqDateTo: '20250228', FactUnit: '3' });
});

test('buildFields: int 조건에 비정수/음수가 오면 거부', () => {
  assert.throws(
    () => buildFields('procItemList', { MatOutDate: '20241001', MatOutDateTo: '20250228', FactUnit: 'abc' }),
    /정수/);
  assert.throws(
    () => buildFields('procItemList', { MatOutDate: '20241001', MatOutDateTo: '20250228', FactUnit: '-1' }),
    /정수/);
});

test('buildFields: 텍스트 조건은 200자로 절단', () => {
  const f = buildFields('procItemList', {
    MatOutDate: '20241001', MatOutDateTo: '20250228', ItemName: 'A'.repeat(500),
  });
  assert.strictEqual(f.ItemName.length, 200);
});

test('buildFields: 알 수 없는 kind는 거부', () => {
  assert.throws(() => buildFields('nope', {}), /unknown kind/);
});

test('trimValue: NCHAR 꼬리 공백 제거 (원본 SP가 고정폭으로 패딩)', () => {
  assert.strictEqual(trimValue('FE202410090002      '), 'FE202410090002');
  assert.strictEqual(trimValue(123), 123);
  assert.strictEqual(trimValue(null), null);
});

test('projectRows: 표시 컬럼만 남기고 미존재 컬럼은 null로 채운다', () => {
  const out = projectRows('reqList', [{ OutReqNo: '202410180007  ', Qty: 5, SecretCol: 'x' }]);
  assert.strictEqual(out.length, 1);
  assert.strictEqual(out[0].OutReqNo, '202410180007');
  assert.strictEqual(out[0].Qty, 5);
  assert.ok(!('SecretCol' in out[0]), '화이트리스트 밖 컬럼이 노출됨');
  assert.strictEqual(out[0].ProgStatusName, null);
});

test('sumColumns: num 컬럼만 합산하고 비숫자는 0으로 취급', () => {
  const t = sumColumns('reqList', [
    { Qty: 10, ProgQty: 3, ItemName: '볼트' },
    { Qty: '5.5', ProgQty: null, ItemName: '너트' },
  ]);
  assert.strictEqual(t.Qty, 15.5);
  assert.strictEqual(t.ProgQty, 3);
  assert.ok(!('ItemName' in t), '문자 컬럼이 합계에 포함됨');
});

test('COLUMNS: 3종 모두 컬럼 키가 중복되지 않는다', () => {
  for (const kind of Object.keys(COLUMNS)) {
    const keys = COLUMNS[kind].map((c) => c.key);
    assert.strictEqual(new Set(keys).size, keys.length, `${kind} 컬럼 키 중복`);
  }
});

test('MAX_ROWS는 양의 정수', () => {
  assert.ok(Number.isInteger(MAX_ROWS) && MAX_ROWS > 0);
});
