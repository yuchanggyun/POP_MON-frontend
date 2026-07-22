import { test } from 'node:test';
import assert from 'node:assert';
import { resolveCustScope, enforceCustScope } from './scope.mjs';

// red-green 핵심: 협력사 세션은 요청값을 "무시"해야 한다 — 이 테스트가 가드의 발화 증거다.
test('협력사 세션(custSeq≠0): 요청 custSeq를 무시하고 세션값 강제', () => {
  const r = resolveCustScope({ custSeq: 50886 }, 99999);
  assert.strictEqual(r.custSeq, 50886);
  assert.strictEqual(r.forced, true);
});

test('협력사 세션: 요청값 없어도 세션값 강제', () => {
  const r = resolveCustScope({ custSeq: 50886 }, undefined);
  assert.strictEqual(r.custSeq, 50886);
  assert.strictEqual(r.forced, true);
});

test('사내 세션(custSeq=0): 요청값 사용', () => {
  const r = resolveCustScope({ custSeq: 0 }, 50886);
  assert.strictEqual(r.custSeq, 50886);
  assert.strictEqual(r.forced, false);
});

test('사내 세션: 요청값 없으면 0(전체)', () => {
  assert.strictEqual(resolveCustScope({ custSeq: 0 }, undefined).custSeq, 0);
});

test('사내 세션: 비정상 요청값(음수/문자/NaN)은 0으로', () => {
  assert.strictEqual(resolveCustScope({ custSeq: 0 }, -5).custSeq, 0);
  assert.strictEqual(resolveCustScope({ custSeq: 0 }, 'abc').custSeq, 0);
});

test('세션 custSeq 결측은 0(사내)으로 간주하지 않고 예외 — 파손 세션 방어', () => {
  assert.throws(() => resolveCustScope({}, 1), /custSeq/);
  assert.throws(() => resolveCustScope(null, 1), /custSeq/);
});

// SP CustSeq 필터 무효 실측(docs/scm-web/probes/pilot_prod_equiv.md) — 앱 레이어 사후 필터 red-green.
test('enforceCustScope: custSeq≠0이면 타사행 제거 (SP 필터 무효 대비 앱 강제)', () => {
  const rows = [{ CustSeq: 50886, a: 1 }, { CustSeq: 0, a: 2 }, { CustSeq: 1, a: 3 }];
  const out = enforceCustScope(rows, { custSeq: 50886, forced: true });
  assert.deepStrictEqual(out.map((r) => r.a), [1]);
});

test('enforceCustScope: custSeq=0(사내 전체)은 무필터 통과', () => {
  const rows = [{ CustSeq: 0 }, { CustSeq: 7 }];
  assert.strictEqual(enforceCustScope(rows, { custSeq: 0, forced: false }).length, 2);
});

test('enforceCustScope: CustSeq 결측/문자행은 custSeq≠0에서 배제(안전측)', () => {
  const rows = [{ CustSeq: null }, {}, { CustSeq: '50886' }];
  assert.strictEqual(enforceCustScope(rows, { custSeq: 50886, forced: true }).length, 1); // '50886'→Number 일치만
});

test('enforceCustScope: scope 파손 시 예외', () => {
  assert.throws(() => enforceCustScope([], null), /custSeq/);
});

// mssql 동명 중복 컬럼 배열 병합 실측(docs/scm-web/probes/osp_orders_equiv.md §3) —
// evdm_SSCMSFCWorkOrderQuery가 CustSeq를 2회 SELECT → row.CustSeq가 [v,v] 배열로 병합되어
// 기존 Number(배열)=NaN이 되고 스코핑 조회가 항상 0건이 되던 결함의 red-green.
test('enforceCustScope: 중복컬럼 배열 CustSeq([73253,73253])도 일치 판정 (mssql 병합 실측)', () => {
  const rows = [{ CustSeq: [73253, 73253] }, { CustSeq: [73253, 0] }, { CustSeq: 73253 }, { CustSeq: [0, 0] }];
  const out = enforceCustScope(rows, { custSeq: 73253, forced: true });
  assert.strictEqual(out.length, 2); // [73253,73253] + 73253. 불일치 배열은 안전측 배제
});
test('enforceCustScope: 빈 배열 CustSeq는 배제', () => {
  assert.strictEqual(enforceCustScope([{ CustSeq: [] }], { custSeq: 1, forced: true }).length, 0);
});
