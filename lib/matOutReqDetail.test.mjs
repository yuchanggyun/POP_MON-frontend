// frontend/lib/matOutReqDetail.test.mjs — 자재출고요청 상세 조회 단위 테스트
// 실행: node --test lib/matOutReqDetail.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  DETAIL_STEPS, buildDetailFields, normalizeRows, trimValue,
} from './matOutReqDetail.mjs';
import { HEADER_FIELDS, DETAIL_COLUMNS } from './matOutReqView.mjs';
import { SP_WHITELIST } from './ksXml.mjs';

test('조회 3계층 SP 가 화이트리스트에 등록돼 있다', () => {
  for (const s of DETAIL_STEPS) {
    assert.ok(SP_WHITELIST[s.sp], `${s.sp} 미등록`);
    assert.strictEqual(SP_WHITELIST[s.sp].pgmSeq, 2002642, `${s.sp} PgmSeq 불일치`);
  }
});

test('★ 계층마다 서비스·블록이 다르다 — 한 블록으로 뭉치면 0행이 된다', () => {
  assert.deepStrictEqual(
    { s: SP_WHITELIST._SPDMMOutReqQuery.serviceSeq, b: SP_WHITELIST._SPDMMOutReqQuery.block },
    { s: 2988, b: 'DataBlock1' });
  assert.deepStrictEqual(
    { s: SP_WHITELIST._SPDMMOutReqGoodQuery.serviceSeq, b: SP_WHITELIST._SPDMMOutReqGoodQuery.block },
    { s: 2988, b: 'DataBlock2' });
  // 자재만 EVDM 서비스다 — 표준 2988 로 부르면 SerialNo 확장이 안 나온다.
  assert.deepStrictEqual(
    { s: SP_WHITELIST.evdm_SPDMMOutReqItemQuery.serviceSeq, b: SP_WHITELIST.evdm_SPDMMOutReqItemQuery.block },
    { s: 2000182, b: 'DataBlock3' });
});

test('★ 조회 키는 OutReqSeq 뿐 — 요청번호는 SP 가 조용히 무시한다', () => {
  // `_SPDMMOutReqQuery` 의 OPENXML WITH 에 OutReqNo 가 없다(원문 실측).
  // 요청번호를 실으면 @OutReqSeq=0 → WHERE A.OutReqSeq=0 → 예외 없이 0행.
  assert.throws(() => buildDetailFields({ OutReqNo: '202607310004' }), /OutReqSeq 는 필수/);
  assert.throws(() => buildDetailFields({}), /OutReqSeq 는 필수/);
  assert.deepStrictEqual(buildDetailFields({ OutReqSeq: '119689' }), { OutReqSeq: '119689' });
});

test('조회 키 검증 — 비정수·음수·0 거부', () => {
  for (const bad of ['abc', '-1', '0', '1.5']) {
    assert.throws(() => buildDetailFields({ OutReqSeq: bad }), /양의 정수|필수/, `${bad} 통과됨`);
  }
});

test('요청번호를 넣어도 봉투에 실리지 않는다 (조용한 0행 재발 방지)', () => {
  const f = buildDetailFields({ OutReqSeq: '1', OutReqNo: '202607310004' });
  assert.ok(!('OutReqNo' in f), 'OutReqNo 가 봉투에 실림');
});

test('trimValue / normalizeRows: NCHAR 꼬리 공백 제거', () => {
  assert.strictEqual(trimValue('FE202410090002   '), 'FE202410090002');
  const [r] = normalizeRows([{ A: 'x  ', B: 3, C: null }]);
  assert.deepStrictEqual(r, { A: 'x', B: 3, C: null });
});

test('★ 헤더 표시 항목에 SP 가 만들지 않는 명칭 컬럼을 쓰지 않는다', () => {
  // `_SPDMMOutReqQuery` 는 FactUnitName/UseTypeName 을 만들지 않는다 — 쓰면 영구 공백이 된다.
  const keys = HEADER_FIELDS.map((f) => f.key);
  assert.ok(!keys.includes('FactUnitName'), 'FactUnitName 은 결과셋에 없다');
  assert.ok(!keys.includes('UseTypeName'), 'UseTypeName 은 결과셋에 없다');
  assert.ok(keys.includes('FactUnit') && keys.includes('UseType'));
});

test('표시 컬럼 키가 계층별로 중복되지 않는다', () => {
  for (const [k, cols] of Object.entries(DETAIL_COLUMNS)) {
    const keys = cols.map((c) => c.key);
    assert.strictEqual(new Set(keys).size, keys.length, `${k} 컬럼 키 중복`);
  }
});

test('★ 표시 정의 모듈은 서버 전용 모듈을 import 하지 않는다 (클라이언트 번들 보호)', () => {
  // matOutReqView 가 ksXml/db 를 끌어오면 mssql→tls 가 클라이언트에 딸려와 페이지가 500 이 된다.
  const src = readFileSync(new URL('./matOutReqView.mjs', import.meta.url), 'utf8');
  for (const bad of ['./ksXml.mjs', './db.mjs', 'mssql']) {
    assert.ok(!src.includes(`from '${bad}'`), `matOutReqView 가 ${bad} 를 import 함`);
  }
  // 화면도 서버 모듈을 직접 import 하면 안 된다.
  const page = readFileSync(new URL('../pages/mat-out/req.js', import.meta.url), 'utf8');
  assert.ok(!page.includes("matOutReqDetail.mjs"), '화면이 서버 전용 모듈을 import 함');
});
