// frontend/lib/matOut.test.mjs — 자재출고 조회 데이터 레이어 단위 테스트
// 실행: node --test lib/matOut.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  FIELD_SPEC, COLUMNS, MAX_ROWS, MAX_RANGE_DAYS, DEFAULT_TIMEOUT_MS,
  buildFields, projectRows, sumColumns, trimValue, sortRows, limitsFor, rangeDays,
} from './matOut.mjs';
import { SP_WHITELIST } from './ksXml.mjs';
import { TABS } from './matOutView.mjs';

test('전 종 SP가 화이트리스트에 등록돼 있다(읽기 가드 통과 조건)', () => {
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

// ─── 2차 전환 3종 (4013 / 1036 / 4544) ────────────────────────────────────────

test('2차 3종 봉투 계약(ServiceSeq/PgmSeq)이 .206 체인 실측값과 일치한다', () => {
  assert.deepStrictEqual(
    { s: SP_WHITELIST._SPDMMOutProcItemGoodQuery.serviceSeq, p: SP_WHITELIST._SPDMMOutProcItemGoodQuery.pgmSeq },
    { s: 3533, p: 4013 });
  assert.deepStrictEqual(
    { s: SP_WHITELIST._SPDOSPMatDelvReqListQuery.serviceSeq, p: SP_WHITELIST._SPDOSPMatDelvReqListQuery.pgmSeq },
    { s: 2330, p: 1036 });
  assert.deepStrictEqual(
    { s: SP_WHITELIST._SPDSFCMatProgressListQuery.serviceSeq, p: SP_WHITELIST._SPDSFCMatProgressListQuery.pgmSeq },
    { s: 4111, p: 4544 });
});

test('1036 @PgmSeq는 1036이어야 한다 — 5537(접수자)/7298(판매)이면 결과가 달라진다', () => {
  // SP 내부 `IF @PgmSeq = 5537` (로그인 사원 관리창고 제한) / `@PgmSeq = 7298` (IsSale=1) 분기 존재.
  assert.strictEqual(SP_WHITELIST._SPDOSPMatDelvReqListQuery.pgmSeq, 1036);
});

test('4013 작업지시번호 조건 필드명은 WorkOrderNo_Q 다 (WorkOrderNo면 OPENXML이 조용히 무시)', () => {
  assert.ok('WorkOrderNo_Q' in FIELD_SPEC.procGoodList.fields);
  assert.ok(!('WorkOrderNo' in FIELD_SPEC.procGoodList.fields));
  const f = buildFields('procGoodList', {
    MatOutDate: '20260701', MatOutDateTo: '20260731', WorkOrderNo_Q: 'FE202607010001',
  });
  assert.strictEqual(f.WorkOrderNo_Q, 'FE202607010001');
});

test('1036: SP에서 죽은 조건(POType/EmpName/DeptName)은 노출하지 않는다', () => {
  // 선언은 있으나 살아있는 SQL에서 미사용/주석. 노출하면 "걸었는데 안 걸러졌다"는 오독을 만든다.
  for (const dead of ['POType', 'EmpName', 'DeptName']) {
    assert.ok(!(dead in FIELD_SPEC.ospMatDelvReqList.fields), `${dead}가 봉투에 노출됨`);
  }
  const tab = TABS.find((t) => t.origin === '1036');
  for (const dead of ['POType', 'EmpName', 'DeptName']) {
    assert.ok(!tab.texts.some((x) => x.key === dead), `${dead}가 화면 조건에 노출됨`);
  }
});

test('기간 축 필드명이 화면별로 다르다 — 탭 정의와 FIELD_SPEC이 일치해야 한다', () => {
  // 불일치하면 기간이 봉투에 안 실려 SP가 전기간으로 확장된다(조용한 대형 조회).
  const KIND_BY_ORIGIN = {
    5369: 'reqList', 1037: 'reqItemList', 1039: 'procItemList',
    4013: 'procGoodList', 1036: 'ospMatDelvReqList', 4544: 'sfcMatProgressList',
  };
  for (const tab of TABS) {
    const spec = FIELD_SPEC[KIND_BY_ORIGIN[Number(tab.origin)]];
    assert.ok(spec, `${tab.origin} 매핑 없음`);
    assert.strictEqual(tab.dateFrom, spec.dateFrom, `${tab.origin} dateFrom 불일치`);
    assert.strictEqual(tab.dateTo, spec.dateTo, `${tab.origin} dateTo 불일치`);
    assert.ok(spec.fields[spec.dateFrom] === 'ymd' && spec.fields[spec.dateTo] === 'ymd',
      `${tab.origin} 기간 필드가 fields에 ymd로 없음`);
  }
  assert.strictEqual(FIELD_SPEC.ospMatDelvReqList.dateFrom, 'PODateFr');
  assert.strictEqual(FIELD_SPEC.sfcMatProgressList.dateFrom, 'WorkOrderDate');
});

test('탭 id가 API KIND_MAP에 전부 등록돼 있다 (라우팅 404 방지)', () => {
  const src = readFileSync(new URL('../pages/api/mat-out/[kind].ts', import.meta.url), 'utf8');
  const map = src.slice(src.indexOf('const KIND_MAP'), src.indexOf('export default'));
  for (const tab of TABS) {
    assert.ok(map.includes(`'${tab.id}'`), `KIND_MAP에 ${tab.id} 없음`);
  }
});

test('탭 조건 키는 모두 FIELD_SPEC 화이트리스트 안에 있다 (조용히 무시되는 조건 방지)', () => {
  const KIND_BY_ORIGIN = {
    5369: 'reqList', 1037: 'reqItemList', 1039: 'procItemList',
    4013: 'procGoodList', 1036: 'ospMatDelvReqList', 4544: 'sfcMatProgressList',
  };
  for (const tab of TABS) {
    const spec = FIELD_SPEC[KIND_BY_ORIGIN[Number(tab.origin)]];
    for (const t of tab.texts) {
      assert.ok(t.key in spec.fields, `${tab.origin} 조건 ${t.key}가 FIELD_SPEC에 없음`);
    }
  }
});

// ─── sortRows: ORDER BY 없는 SP의 절단 안전성 ────────────────────────────────

test('sortRows: sort 미지정이면 원래 순서를 보존한다 (1036은 SP 내부 ORDER BY 사용)', () => {
  const rows = [{ a: 3 }, { a: 1 }, { a: 2 }];
  assert.deepStrictEqual(sortRows(FIELD_SPEC.ospMatDelvReqList, rows), rows);
  assert.strictEqual(FIELD_SPEC.ospMatDelvReqList.sort, null);
});

test('sortRows: 지정 키 순서로 결정적으로 정렬한다', () => {
  const spec = { sort: ['MatOutDate', 'MatOutNo'] };
  const out = sortRows(spec, [
    { MatOutDate: '20260703', MatOutNo: 'B' },
    { MatOutDate: '20260701', MatOutNo: 'Z' },
    { MatOutDate: '20260701', MatOutNo: 'A' },
  ]);
  assert.deepStrictEqual(out.map((r) => `${r.MatOutDate}/${r.MatOutNo}`),
    ['20260701/A', '20260701/Z', '20260703/B']);
});

test('sortRows: 숫자 컬럼은 사전순이 아니라 수치로 비교한다', () => {
  const out = sortRows({ sort: ['Seq'] }, [{ Seq: 10 }, { Seq: 9 }, { Seq: 100 }]);
  assert.deepStrictEqual(out.map((r) => r.Seq), [9, 10, 100]);
});

test('sortRows: null/undefined가 섞여도 예외 없이 결정적이다', () => {
  const spec = { sort: ['A', 'B'] };
  const input = [{ A: null, B: 2 }, { A: 'x', B: 1 }, { A: undefined, B: 1 }];
  const once = sortRows(spec, input).map((r) => `${r.A}|${r.B}`);
  const twice = sortRows(spec, [...input].reverse()).map((r) => `${r.A}|${r.B}`);
  assert.deepStrictEqual(once, twice, '입력 순서에 따라 결과가 달라짐(비결정적)');
});

test('sortRows: 원본 배열을 변형하지 않는다 (불변)', () => {
  const rows = [{ A: 2 }, { A: 1 }];
  const snapshot = JSON.stringify(rows);
  sortRows({ sort: ['A'] }, rows);
  assert.strictEqual(JSON.stringify(rows), snapshot);
});

test('ORDER BY 없는 SP는 sort가 지정돼 있어야 한다 (무순 절단 = 임의 행 유실)', () => {
  // 4013·4544 는 .206 원문에 ORDER BY 0건 — 웹이 정렬을 확정해야 절단이 안전하다.
  for (const kind of ['procGoodList', 'sfcMatProgressList']) {
    const s = FIELD_SPEC[kind].sort;
    assert.ok(Array.isArray(s) && s.length >= 3, `${kind} sort 키 부족`);
  }
});

test('2차 3종 표시 컬럼이 비어 있지 않고 키가 중복되지 않는다', () => {
  for (const kind of ['procGoodList', 'ospMatDelvReqList', 'sfcMatProgressList']) {
    const cols = COLUMNS[kind];
    assert.ok(cols && cols.length > 10, `${kind} 컬럼 부족`);
    const keys = cols.map((c) => c.key);
    assert.strictEqual(new Set(keys).size, keys.length, `${kind} 컬럼 키 중복`);
  }
});

// ─── 화면별 상한 (행수 / 기간 / 실행시간) ────────────────────────────────────

test('rangeDays: 양끝 포함 일수', () => {
  assert.strictEqual(rangeDays('20260701', '20260701'), 1);
  assert.strictEqual(rangeDays('20260701', '20260731'), 31);
  assert.strictEqual(rangeDays('20251231', '20260101'), 2); // 연 경계
  assert.strictEqual(rangeDays('20240228', '20240301'), 3); // 윤년 2/29 포함
});

test('limitsFor: 미지정 화면은 기본값을 쓴다 (기존 3탭 무변경)', () => {
  for (const kind of ['reqList', 'reqItemList', 'procItemList']) {
    assert.deepStrictEqual(limitsFor(FIELD_SPEC[kind]),
      { maxRows: MAX_ROWS, maxRangeDays: MAX_RANGE_DAYS, timeoutMs: DEFAULT_TIMEOUT_MS });
  }
});

test('limitsFor: 2차 3종은 운영 실측 기반 상한을 갖는다', () => {
  // 4013·4544는 기본 3,000행으로 절단돼 못 쓴다(4544는 7일 조회도 절단) → 20,000.
  assert.strictEqual(limitsFor(FIELD_SPEC.procGoodList).maxRows, 20_000);
  assert.strictEqual(limitsFor(FIELD_SPEC.sfcMatProgressList).maxRows, 20_000);
  // 4544만 기간·시간 상한을 좁힌다(31일 28.2초 실측).
  assert.strictEqual(limitsFor(FIELD_SPEC.sfcMatProgressList).maxRangeDays, 31);
  assert.ok(limitsFor(FIELD_SPEC.sfcMatProgressList).timeoutMs > DEFAULT_TIMEOUT_MS);
});

test('buildFields: 기간 상한 초과는 400 대상 오류 — 4544는 31일', () => {
  assert.throws(
    () => buildFields('sfcMatProgressList', { WorkOrderDate: '20260601', WorkOrderDateTo: '20260731' }),
    /조회기간은 최대 31일입니다 \(요청 61일\)/);
  // 경계값 31일은 통과한다.
  assert.doesNotThrow(
    () => buildFields('sfcMatProgressList', { WorkOrderDate: '20260701', WorkOrderDateTo: '20260731' }));
});

test('buildFields: 상한 미지정 화면은 366일까지 허용(기존 동작 보존)', () => {
  assert.doesNotThrow(
    () => buildFields('reqList', { ReqDate: '20250801', ReqDateTo: '20260731' })); // 366일
  assert.throws(
    () => buildFields('reqList', { ReqDate: '20250101', ReqDateTo: '20260731' }), /조회기간은 최대/);
});

test('4013 공정품 라벨은 원본 그리드의 뒤바뀐 Title을 따르지 않는다', () => {
  // 원본 _TCAPgmSheets: AssyItemName→'공정품번', AssyItemNo→'공정품명' (뒤바뀜).
  const cols = COLUMNS.procGoodList;
  assert.strictEqual(cols.find((c) => c.key === 'AssyItemNo').label, '공정품번');
  assert.strictEqual(cols.find((c) => c.key === 'AssyItemName').label, '공정품명');
});
