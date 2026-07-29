// BOMHub PBOM출고요청 2화면 — 계약 락 + 입력 정규화 테스트
// 실행: cd frontend && node --test lib/bomHubPbomMatOut.test.mjs
//
// 이 테스트가 지키는 불변식:
//   I-A  SP 4종이 SP_WHITELIST 에 등재되어 있고 엔트리 값이 고정
//   I-B  variant → SP/pgmSeq 매핑이 고정 (std=2003664 / cp=2003699)
//   I-C  DefaultValue InOutCheckYN='1' 이 서버에서 강제됨  ← 빠뜨리면 결과 전량 부풀음
//   I-D  좁힘 3키(BizUnit/SpecSeq/OrderInfoSeq) 필수 강제
//   I-E  화이트리스트 밖 키가 봉투에 실리지 않음
//   I-F  정렬 tie-breaker 에 BomOrderSeq 포함 (원본 ORDER BY 결손 보정)
//   I-G  CP 전용 4열이 std 에서 제외됨

import test from 'node:test';
import assert from 'node:assert/strict';

import { assertWhitelisted } from './ksXml.mjs';
import {
  VARIANTS, resolveVariant, pbomColumnsFor, SORT_KEYS,
  ORDERINFO_DEFAULTS, PBOM_FIELDS, rowState, fmtYmd, trimFlag,
} from './bomHubPbomMatOutCodes.mjs';
import {
  buildSpecFields, buildOrderInfoFields, buildPbomFields, buildTrackingFields, stableSort,
} from './bomHubPbomMatOut.mjs';

// ─── I-A. SP 화이트리스트 계약 락 ─────────────────────────────────────────────
test('I-A: 신규 SP 3종이 화이트리스트에 등재되고 엔트리가 고정이다', () => {
  assert.deepEqual(assertWhitelisted('evdm_SPDGroupStructurePBOMMatOut_Query'), {
    serviceSeq: 2003169, block: 'DataBlock2', pgmSeq: 2003664,
  });
  assert.deepEqual(assertWhitelisted('evdm_SPDGroupStructurePBOMMatOut_CP_Query'), {
    serviceSeq: 2003169, block: 'DataBlock2', pgmSeq: 2003699,
  });
  assert.deepEqual(assertWhitelisted('evdm_SPDGroupStructurePBOMMatOutTracking_Query'), {
    serviceSeq: 2003169, block: 'DataBlock3', pgmSeq: 2003664,
  });
});

test('I-A2: 재사용하는 _WEB 사본 2종도 그대로다', () => {
  assert.equal(assertWhitelisted('Evdm_SPDSpecMQuery_WEB').serviceSeq, 2002727);
  assert.equal(assertWhitelisted('Evdm_SPDSpecMQuery_WEB').block, 'DataBlock1');
  assert.equal(assertWhitelisted('EVDM_SPDSpecOrderInfoQuery_WEB').serviceSeq, 2002728);
  assert.equal(assertWhitelisted('EVDM_SPDSpecOrderInfoQuery_WEB').block, 'DataBlock2');
});

test('I-A3: 화이트리스트 밖 SP 는 거부된다', () => {
  assert.throws(() => assertWhitelisted('evdm_SPDGroupStructurePBOMMatOut_WorkOrder_Jump'));
});

// ─── I-B. variant 매핑 ────────────────────────────────────────────────────────
test('I-B: variant → SP/pgmSeq 매핑이 고정이다', () => {
  assert.equal(VARIANTS.std.pbomSp, 'evdm_SPDGroupStructurePBOMMatOut_Query');
  assert.equal(VARIANTS.std.pgmSeq, 2003664);
  assert.equal(VARIANTS.cp.pbomSp, 'evdm_SPDGroupStructurePBOMMatOut_CP_Query');
  assert.equal(VARIANTS.cp.pgmSeq, 2003699);
  assert.equal(resolveVariant('CP').key, 'cp');       // 대소문자 무관
  assert.throws(() => resolveVariant('xx'), /알 수 없는 variant/);
  assert.throws(() => resolveVariant(''), /알 수 없는 variant/);
});

// ─── I-C. 🔴 DefaultValue 강제 (가장 중요) ────────────────────────────────────
test("I-C: InOutCheckYN 미지정이면 서버가 '1'(출하완료제외)을 강제한다", () => {
  const base = { BizUnit: 2, SpecSeq: 2002041 };
  assert.equal(buildOrderInfoFields(base).InOutCheckYN, '1');
  assert.equal(buildOrderInfoFields({ ...base, InOutCheckYN: '' }).InOutCheckYN, '1');
  assert.equal(buildOrderInfoFields({ ...base, InOutCheckYN: null }).InOutCheckYN, '1');
  assert.equal(ORDERINFO_DEFAULTS.InOutCheckYN, '1');
});

test("I-C2: 사용자가 명시적으로 '0' 을 주면 존중한다 (전체 조회)", () => {
  const f = buildOrderInfoFields({ BizUnit: 2, SpecSeq: 2002041, InOutCheckYN: '0' });
  assert.equal(f.InOutCheckYN, '0');
});

test("I-C3: '1'/'0' 외의 값은 '1' 로 수렴한다 (nchar 패딩 포함)", () => {
  const b = { BizUnit: 2, SpecSeq: 2002041 };
  assert.equal(buildOrderInfoFields({ ...b, InOutCheckYN: '1 ' }).InOutCheckYN, '1');
  assert.equal(buildOrderInfoFields({ ...b, InOutCheckYN: 'Y' }).InOutCheckYN, '1');
  assert.equal(buildOrderInfoFields({ ...b, InOutCheckYN: '0 ' }).InOutCheckYN, '0');
});

// ─── I-D. 좁힘 필수 강제 ──────────────────────────────────────────────────────
test('I-D: order-infos 는 BizUnit·SpecSeq 를 필수로 요구한다', () => {
  assert.throws(() => buildOrderInfoFields({}), /BizUnit/);
  assert.throws(() => buildOrderInfoFields({ BizUnit: 2 }), /SpecSeq/);
  assert.throws(() => buildOrderInfoFields({ BizUnit: 0, SpecSeq: 1 }), /BizUnit/);
  assert.throws(() => buildOrderInfoFields({ BizUnit: 2, SpecSeq: 0 }), /SpecSeq/);
});

test('I-D2: pbom 은 좁힘 3키를 전부 필수로 요구한다', () => {
  assert.throws(() => buildPbomFields({ SpecSeq: 1, OrderInfoSeq: 1 }), /BizUnit/);
  assert.throws(() => buildPbomFields({ BizUnit: 2, OrderInfoSeq: 1 }), /SpecSeq/);
  assert.throws(() => buildPbomFields({ BizUnit: 2, SpecSeq: 1 }), /OrderInfoSeq/);
  assert.throws(() => buildPbomFields({ BizUnit: 2, SpecSeq: 1, OrderInfoSeq: 0 }), /OrderInfoSeq/);
  // 비정수 거부
  assert.throws(() => buildPbomFields({ BizUnit: '2.5', SpecSeq: 1, OrderInfoSeq: 1 }), /BizUnit/);
  assert.throws(() => buildPbomFields({ BizUnit: 'abc', SpecSeq: 1, OrderInfoSeq: 1 }), /BizUnit/);
});

test('I-D3: 3키가 채워지면 통과하고 선택 필드는 0/빈문자로 정규화된다', () => {
  const f = buildPbomFields({ BizUnit: 2, SpecSeq: 2002041, OrderInfoSeq: 123 });
  assert.equal(f.BizUnit, 2);
  assert.equal(f.SpecSeq, 2002041);
  assert.equal(f.OrderInfoSeq, 123);
  assert.equal(f.ModelSeq, 0);       // 0 = 전체
  assert.equal(f.SerialNo, '');
  assert.equal(f.WorkOrderSeq, 0);   // 0 = 전체
});

test('I-D4: tracking 은 BomOrderSeq·BomOrderSerl 을 필수로 요구한다', () => {
  assert.throws(() => buildTrackingFields({}), /BomOrderSeq/);
  assert.throws(() => buildTrackingFields({ BomOrderSeq: 1 }), /BomOrderSerl/);
  assert.deepEqual(buildTrackingFields({ BomOrderSeq: 5, BomOrderSerl: 7 }),
    { BomOrderSeq: 5, BomOrderSerl: 7 });
});

// ─── I-E. 화이트리스트 밖 키 차단 ─────────────────────────────────────────────
test('I-E: 정의 밖 키는 봉투에 실리지 않는다', () => {
  const f = buildPbomFields({
    BizUnit: 2, SpecSeq: 1, OrderInfoSeq: 1,
    ProdPlanNo: 'X', evil: 1, "'; DROP TABLE": 1,
  });
  assert.deepEqual(Object.keys(f).sort(), [...PBOM_FIELDS].sort());
  assert.equal(f.ProdPlanNo, undefined);  // CP 판이 받지만 SP 내부에서 덮어써 무의미 → 제외
  assert.equal(f.evil, undefined);
});

test('I-E2: specs 는 BizUnit·SpecSeq 만 싣는다', () => {
  const f = buildSpecFields({ BizUnit: 2, hack: 'x' });
  assert.deepEqual(Object.keys(f).sort(), ['BizUnit', 'SpecSeq']);
});

// ─── I-F. 정렬 tie-breaker ────────────────────────────────────────────────────
test('I-F: SORT_KEYS 에 BomOrderSeq 가 포함된다 (원본 ORDER BY 결손 보정)', () => {
  assert.ok(SORT_KEYS.includes('BomOrderSeq'),
    '원본 ORDER BY 에 실 PK 의 BomOrderSeq 가 빠져 동률이 생긴다 — 반드시 보강해야 한다');
  assert.deepEqual([...SORT_KEYS],
    ['SpecDetailName', 'SpecSerl', 'BOMLevel', 'BomOrderSeq', 'BomOrderSerl']);
});

test('I-F2: 동률 입력이 결정적으로 정렬된다 (자기재현성)', () => {
  const rows = [
    { SpecDetailName: 'A', SpecSerl: 1, BOMLevel: 1, BomOrderSeq: 20, BomOrderSerl: 1 },
    { SpecDetailName: 'A', SpecSerl: 1, BOMLevel: 1, BomOrderSeq: 10, BomOrderSerl: 1 },
    { SpecDetailName: 'A', SpecSerl: 1, BOMLevel: 1, BomOrderSeq: 15, BomOrderSerl: 1 },
  ];
  const a = stableSort(rows).map((r) => r.BomOrderSeq);
  const b = stableSort([...rows].reverse()).map((r) => r.BomOrderSeq);
  assert.deepEqual(a, [10, 15, 20]);
  assert.deepEqual(a, b, '입력 순서가 달라도 결과가 같아야 한다');
});

// ─── I-G. CP 전용 컬럼 ────────────────────────────────────────────────────────
test('I-G: cp 는 41열, std 는 37열이며 차이는 CP 전용 4열뿐이다', () => {
  const std = pbomColumnsFor('std');
  const cp = pbomColumnsFor('cp');
  assert.equal(std.length, 37);
  assert.equal(cp.length, 41);
  const only = cp.filter((c) => !std.some((s) => s.field === c.field)).map((c) => c.field);
  assert.deepEqual(only, ['ChildProcName', 'ParentProcName', 'ProcItemNo', 'ProdItemNo']);
});

// ─── 행 상태 색상 (원본 Lua 이식) ─────────────────────────────────────────────
test('행 색상 규칙이 원본 Lua 우선순위를 따른다', () => {
  assert.equal(rowState({ OrderQty: 10, OutQty: 10, OutReqQty: 10, InOutCheckYN: '1' }).color, '#ffffff');
  assert.equal(rowState({ OrderQty: 10, OutQty: 0, OutReqQty: 10, InOutCheckYN: '1' }).color, '#e49684');
  assert.equal(rowState({ OrderQty: 10, OutQty: 3, OutReqQty: 0, InOutCheckYN: '1' }).color, '#3cef81');
  assert.equal(rowState({ OrderQty: 10, OutQty: 0, OutReqQty: 3, InOutCheckYN: '1' }).color, '#fff9b6');
  assert.equal(rowState({ OrderQty: 10, OutQty: 0, OutReqQty: 0, InOutCheckYN: '1' }).code, 'READY');
  assert.equal(rowState({ OrderQty: 10, OutQty: 0, OutReqQty: 0, InOutCheckYN: '0' }).readOnly, true);
});

// ─── 표시 유틸 ────────────────────────────────────────────────────────────────
test('fmtYmd / trimFlag 경계값', () => {
  assert.equal(fmtYmd('20260729'), '2026-07-29');
  assert.equal(fmtYmd(''), '');
  assert.equal(fmtYmd('2026-07'), '2026-07');
  assert.equal(trimFlag('1 '), '1');
  assert.equal(trimFlag(null), '');
});
