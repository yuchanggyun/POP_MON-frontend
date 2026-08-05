// /scm/label-print 유닛 — **소유 선검증이 유일한 스코핑 수단**이므로 그 경계를 집중 고정한다.
import { test } from 'node:test';
import assert from 'node:assert';
import {
  INOUT_TYPE_DEAL_SCM, buildLabelQueryFields, checkDealScope, normalizeFlags,
  buildPrintRows, LABEL_FLAG_KEYS,
} from './labelPrint.mjs';

test('buildLabelQueryFields — 봉투 4필드, InOutType 은 서버 고정', () => {
  const f = buildLabelQueryFields('123');
  assert.deepStrictEqual(Object.keys(f), ['InOutType', 'InOutSeq', 'BizUnit', 'LocationNo']);
  assert.strictEqual(f.InOutType, INOUT_TYPE_DEAL_SCM);
  assert.strictEqual(f.InOutSeq, 123);
});

// ★요청이 InOutType 을 바꿔 다른 브랜치(스코핑 불가 구간)로 넘어가지 못하게 한다.
test('buildLabelQueryFields — 요청값으로 InOutType 을 바꿀 수 없다', () => {
  assert.strictEqual(buildLabelQueryFields({ InOutType: 2000117002, seq: 1 }).InOutType, INOUT_TYPE_DEAL_SCM);
  assert.strictEqual(buildLabelQueryFields('abc').InOutSeq, 0);
});

test('checkDealScope — 사내(custSeq=0)는 통과', () => {
  assert.strictEqual(checkDealScope({ dealNo: 'D1', custSeqs: [111, 222] }, { custSeq: 0 }), null);
});

test('checkDealScope — 협력사는 자기 명세서만 통과', () => {
  assert.strictEqual(checkDealScope({ dealNo: 'D1', custSeqs: [23862] }, { custSeq: 23862 }), null);
  assert.ok(checkDealScope({ dealNo: 'D1', custSeqs: [51442] }, { custSeq: 23862 }));
});

// ★★핵심 red-green: DealNo 에 타사가 섞이면 **자기 것이 포함돼 있어도** 막는다.
//   조회 SP 가 DealNo 전체를 반환하므로, 통과시키면 타사 행이 그대로 나간다.
//   `.206` 실측 274,755개 DealNo 중 11개가 실제로 혼재한다 — 가설이 아니다.
test('checkDealScope — 혼재 DealNo 는 자기 거래처가 포함돼도 차단', () => {
  const mixed = { dealNo: 'D-MIX', custSeqs: [23862, 51442] };
  assert.ok(checkDealScope(mixed, { custSeq: 23862 }), '혼재인데 통과하면 타사 행이 유출된다');
});

test('checkDealScope — 없는 명세서/파손 세션은 차단, 존재 여부를 흘리지 않는다', () => {
  assert.ok(checkDealScope(null, { custSeq: 23862 }));
  assert.ok(checkDealScope({ dealNo: 'D1', custSeqs: [51442] }, {}));
  // 타사 소유와 부재의 메시지가 같아야 한다(존재 추측 차단)
  assert.strictEqual(
    checkDealScope({ dealNo: 'D1', custSeqs: [51442] }, { custSeq: 23862 }),
    checkDealScope(null, { custSeq: 23862 }),
  );
});

test('normalizeFlags — 8종 전부 불리언으로, 기본 해제', () => {
  const f = normalizeFlags(undefined);
  assert.deepStrictEqual(Object.keys(f), LABEL_FLAG_KEYS);
  assert.ok(Object.values(f).every((v) => v === false));
  assert.strictEqual(normalizeFlags({ isOrigin: '1' }).isOrigin, true);
  assert.strictEqual(normalizeFlags({ isOrigin: 'yes' }).isOrigin, false);
});

const ROW = {
  ItemSeq: 71445, ItemNo: 'D-162', ItemName: 'ARC', ItemClassName: '완제품',
  UnitSeq: 1, UnitName: 'EA', Qty: 1, InQty: 5, WHSeq: 0, WHName: '',
};

// ★출력 SP 가 참조하는 컬럼이 하나라도 빠지면 _SCAOpenXmlToTemp 가 컬럼을 안 만들어
//   SP 가 Invalid column name 으로 죽는다. 21필드를 고정한다.
test('buildPrintRows — 출력 SP 가 참조하는 21필드를 모두 채운다', () => {
  const [r] = buildPrintRows([ROW], {}, {});
  assert.deepStrictEqual(Object.keys(r).sort(), [
    'DataSeq', 'InQty', 'IsClass', 'IsLocation', 'IsLocationNo', 'IsOldItemNo', 'IsOrigin',
    'IsOtherItemNo', 'IsPrintDate', 'IsUseEA', 'ItemClassName', 'ItemName', 'ItemNo', 'ItemSeq',
    'LocationNo', 'OldItemNo', 'OriginName', 'PrintQty', 'Qty', 'UnitName', 'WHName',
  ]);
});

test('buildPrintRows — DataSeq 는 1부터, 플래그는 0/1 문자열', () => {
  const rows = buildPrintRows([ROW, ROW], { isOrigin: true }, {});
  assert.deepStrictEqual(rows.map((r) => r.DataSeq), [1, 2]);
  assert.strictEqual(rows[0].IsOrigin, '1');
  assert.strictEqual(rows[0].IsClass, '0');
});

test('buildPrintRows — 라벨 장수: 기본 1, 상한 999, 비정상 입력은 1', () => {
  assert.strictEqual(buildPrintRows([ROW], {}, {})[0].Qty, 1);
  assert.strictEqual(buildPrintRows([ROW], {}, { 0: 7 })[0].Qty, 7);
  assert.strictEqual(buildPrintRows([ROW], {}, { 0: 100000 })[0].Qty, 999);
  assert.strictEqual(buildPrintRows([ROW], {}, { 0: -3 })[0].Qty, 1);
  assert.strictEqual(buildPrintRows([ROW], {}, { 0: 'x' })[0].Qty, 1);
});

// 이 브랜치가 출력하지 않는 값을 웹이 임의로 지어내지 않는다(원본 충실).
test('buildPrintRows — 미출력 필드(구품번/원산지/로케이션)는 빈 값 유지', () => {
  const [r] = buildPrintRows([ROW], { isOrigin: true, isOldItemNo: true, isLocationNo: true }, {});
  assert.strictEqual(r.OldItemNo, '');
  assert.strictEqual(r.OriginName, '');
  assert.strictEqual(r.LocationNo, '');
  assert.strictEqual(r.PrintQty, 0); // 0 이면 출력 SP 가 InQty 를 쓴다(원본 L74)
});
