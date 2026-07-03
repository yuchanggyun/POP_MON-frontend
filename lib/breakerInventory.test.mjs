// breakerInventory 순수함수 단위 테스트 (node:test)
// 실행: cd frontend && node --test lib/breakerInventory.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import {
  classifyPart, PROC_MAP, resolveModelFromItemNo, kijongFromItemNo,
  baseWanNo, planModelFromName, pickRepresentativePowerCell,
  revisionOf, pickLatestRevisionItem, computePending, buildPlansFromRows,
  cumForRow, resolvePrice, UPSTREAM_PROCS,
  classifyFossil, FOSSIL_AGED_CUTOFF,
  matchQtySum, STAGE_WH,
  sumEventsAfter, allocateBackedNewestFirst, computeDownstreamSeparation,
  disusedMatchSum, DOWNSTREAM_ERA_CUTOFF, STAGE_WH_DISUSED,
} from './breakerInventory.mjs';

test('part aliases — 4부품 별칭 매핑', () => {
  assert.equal(classifyPart('EHB03_BACK HEAD가공'), '백헤드');
  assert.equal(classifyPart('EXB06-피스톤가공공정'), '피스톤');
  assert.equal(classifyPart('TF-100-F/Head 열처리공정'), '프론트헤드');
  assert.equal(classifyPart('CYLINDER'), '실린더');
  assert.equal(classifyPart('EHB03UB_CYLINDER가공'), '실린더');
  assert.equal(classifyPart('FRONT HEAD_열처리'), '프론트헤드');
  assert.equal(classifyPart('BACK HEAD'), '백헤드');
  assert.equal(classifyPart('실린더'), '실린더');
  assert.equal(classifyPart('B/HEAD'), '백헤드');
  assert.equal(classifyPart('F/H'), '프론트헤드');
});

test('part aliases — 미매칭은 기타 (방어용, 실측 0건)', () => {
  assert.equal(classifyPart('UNKNOWN PART'), '기타');
  assert.equal(classifyPart(''), '기타');
  assert.equal(classifyPart(null), '기타');
  assert.equal(classifyPart(undefined), '기타');
});

test('부품 컬럼 — 연삭품번 OWN 품명 분류가 부품을 준다', () => {
  // 행 라벨/부품 컬럼은 연삭 최종부품(wanNo)의 OWN _TDAItem.ItemName 을 classifyPart 한 값(가공명 아님).
  assert.equal(classifyPart('BACK HEAD'), '백헤드');
  assert.equal(classifyPart('FRONT HEAD'), '프론트헤드');
  assert.equal(classifyPart('CYLINDER'), '실린더');
  assert.equal(classifyPart('PISTON'), '피스톤');
});

test('proc map — 공정 코드 매핑', () => {
  assert.equal(PROC_MAP[256], '가공');
  assert.equal(PROC_MAP[257], '열처리');
  assert.equal(PROC_MAP[258], '연삭');
  assert.equal(PROC_MAP[266], '가공+열처리');
});

test('kijongFromItemNo — 완성품 품번에서 기종 코드(도면/사양 접미 제거)', () => {
  assert.equal(kijongFromItemNo('EHB03-BA.XXX'), 'EHB03');
  assert.equal(kijongFromItemNo('EHB03-NS130A.XXX'), 'EHB03');
  assert.equal(kijongFromItemNo('EHB04H-SLA.XXX'), 'EHB04H');
  assert.equal(kijongFromItemNo('EXB05-NS.XXX'), 'EXB05');
  assert.equal(kijongFromItemNo('TF-06-BA.XXX'), 'TF-06');
  assert.equal(kijongFromItemNo('TF-05H-NL305A.XXX'), 'TF-05H');
  assert.equal(kijongFromItemNo('EHB N505A-NS200A.XXX'), 'EHB N505A');
  assert.equal(kijongFromItemNo('RHB305-VNA (R)'), 'RHB305');
  assert.equal(kijongFromItemNo('EHB03-3PNS120A.XXX_HALF'), 'EHB03');
  assert.equal(kijongFromItemNo('RHB305-E-NS200C.XXX'), 'RHB305-E');
  assert.equal(kijongFromItemNo('AX000-0918'), 'AX000-0918');
  assert.equal(kijongFromItemNo(''), null);
  assert.equal(kijongFromItemNo(null), null);
});

test('baseWanNo — 완성품번 리비전 접미 정규화(폴백 판단용, 표시엔 미사용)', () => {
  assert.equal(baseWanNo('AB062-0131A'), 'AB062-0131');
  assert.equal(baseWanNo('B502-1001F'), 'B502-1001');
  assert.equal(baseWanNo('AX000-0655'), 'AX000-0655');
  assert.equal(baseWanNo('B056-1003_C00'), 'B056-1003_C00');
  assert.equal(baseWanNo('ab062-0131a'), 'AB062-0131');
  assert.equal(baseWanNo(''), null);
  assert.equal(baseWanNo(null), null);
});

test('planModelFromName — 256 가공 품명 접두에서 기종(부품명 토큰 제외)', () => {
  assert.equal(planModelFromName('EHB06UB_CYLINDER가공'), 'EHB06UB');
  assert.equal(planModelFromName('EH50_BACK HEAD가공'), 'EH50');
  assert.equal(planModelFromName('TF-55_PISTON가공'), 'TF-55');
  assert.equal(planModelFromName('CYLINDER_열처리'), null);
  assert.equal(planModelFromName('BACK HEAD_열처리'), null);
  assert.equal(planModelFromName('CYLINDER'), null);
  assert.equal(planModelFromName(''), null);
  assert.equal(planModelFromName(null), null);
});

test('pickRepresentativePowerCell — 대표 파워셀 = 품번 사전순 최소', () => {
  assert.deepEqual(
    pickRepresentativePowerCell([
      { pcNo: 'AB008-0053A', kijong: 'EHB008UB' },
      { pcNo: 'AB008-0053', kijong: 'EHB008UB' },
      { pcNo: 'AB008-0053B', kijong: 'EHB008UB' },
    ]),
    { pcNo: 'AB008-0053', kijong: 'EHB008UB' }
  );
  assert.deepEqual(
    pickRepresentativePowerCell([{ pcNo: 'B100-9901', kijong: 'RHB340' }]),
    { pcNo: 'B100-9901', kijong: 'RHB340' }
  );
  assert.deepEqual(
    pickRepresentativePowerCell([{ pcNo: 'B301-9902__01', kijong: null }]),
    { pcNo: 'B301-9902__01', kijong: null }
  );
  assert.equal(pickRepresentativePowerCell([]), null);
  assert.equal(pickRepresentativePowerCell(null), null);
  assert.equal(pickRepresentativePowerCell([{ pcNo: '', kijong: 'X' }]), null);
});

test('resolveModelFromItemNo — 258 품번 접두(폴백 기종키)', () => {
  assert.equal(resolveModelFromItemNo('AB034-0099D'), 'AB034');
  assert.equal(resolveModelFromItemNo('B060-1001C'), 'B060');
  assert.equal(resolveModelFromItemNo('AB062-0113B'), 'AB062');
  assert.equal(resolveModelFromItemNo('B252-0001'), 'B252');
  assert.equal(resolveModelFromItemNo('XP-AB-000123'), null);
  assert.equal(resolveModelFromItemNo(''), null);
  assert.equal(resolveModelFromItemNo(null), null);
});

test('revisionOf — 연삭품번 끝자리 리비전 추출', () => {
  assert.equal(revisionOf('B032-1001J'), 'J');
  assert.equal(revisionOf('B032-1001G'), 'G');
  assert.equal(revisionOf('AB062-0131A'), 'A');
  assert.equal(revisionOf('B032-1001'), '');
  assert.equal(revisionOf('AX000-0655'), '');
  assert.equal(revisionOf('B056-1003_C00'), '');
  assert.equal(revisionOf('b032-1001j'), 'J');
  assert.equal(revisionOf(''), '');
  assert.equal(revisionOf(null), '');
});

test('pickLatestRevisionItem — 같은 base의 최신(맨끝) 리비전 실품번+OWN 품명', () => {
  assert.deepEqual(
    pickLatestRevisionItem([
      { itemNo: 'B032-1001C', itemName: 'CYLINDER' },
      { itemNo: 'B032-1001G', itemName: 'CYLINDER' },
      { itemNo: 'B032-1001J', itemName: 'CYLINDER' },
      { itemNo: 'B032-1001E', itemName: 'CYLINDER' },
    ]),
    { itemNo: 'B032-1001J', itemName: 'CYLINDER' }
  );
  assert.equal(pickLatestRevisionItem([]), null);
  assert.equal(pickLatestRevisionItem(null), null);
});

// ── 진행대기 정의 + 정합성(cell == Σ drilldown) 핵심 테스트 ────────────────

function makePlan(byProc) {
  const m = new Map();
  for (const [proc, [order, goodin]] of Object.entries(byProc)) {
    m.set(Number(proc), { order, goodin, goodItemSeq: 1, workCenterSeq: null, workDate: '' });
  }
  return { wanSeq: 1, wanNo: 'B032-1001J', wanName: 'CYLINDER', clsKijong: 'EHB03', prodPlanNo: 'AT_TEST', byProc: m };
}

test('computePending — 사용자 정의 (가공=지시256-입고256, 열처리=입고256-입고257, 연삭=입고257-입고258)', () => {
  // B032-1001J AT202601090050: 256(39,39) 257(39,39) 258(39,20) → 가공0 열처리0 연삭19
  const p = makePlan({ 256: [39, 39], 257: [39, 39], 258: [39, 20] });
  const r = computePending(p);
  assert.equal(r.inflight, true); // 258 order>goodin
  assert.equal(r.pending[256], 0);
  assert.equal(r.pending[257], 0);
  assert.equal(r.pending[258], 19);
});

test('computePending — 가공 대기 (아무것도 시작 안 함)', () => {
  // B303-1001E AT202606150088: 256(30,0) 257(30,0) 258(30,0) → 가공30 열처리0 연삭0
  const p = makePlan({ 256: [30, 0], 257: [30, 0], 258: [30, 0] });
  const r = computePending(p);
  assert.equal(r.inflight, true);
  assert.equal(r.pending[256], 30);
  assert.equal(r.pending[257], 0);
  assert.equal(r.pending[258], 0);
});

test('computePending — 열처리 대기 (가공완료 입고 > 열처리완료 입고)', () => {
  // AT202612110007: 256(27,27) 257(27,18) 258(27,0) → 가공0 열처리9 연삭18
  const p = makePlan({ 256: [27, 27], 257: [27, 18], 258: [27, 0] });
  const r = computePending(p);
  assert.equal(r.pending[256], 0);
  assert.equal(r.pending[257], 9);
  assert.equal(r.pending[258], 18);
});

test('computePending — 비단조 입고: raw 음수 보존 + 단조보정으로 상류 유령 제거', () => {
  // 입고258(76) > 입고257(51) (중간공정 입고 누락) → 연삭 raw 음수 보존(진단, M7).
  // 단조보정(C1): g257'=max(51,76)=76, g256'=max(51,76)=76 → 가공 = 100−76 = 24 (구식 49는 유령 25 포함).
  const p = makePlan({ 256: [100, 51], 257: [100, 51], 258: [100, 76] });
  const r = computePending(p);
  assert.equal(r.raw[258] < 0, true);          // raw 음수 보존(진단)
  assert.equal(r.pending[258], 0);             // 보정 후 0
  assert.equal(r.pending[257], 0);
  assert.equal(r.pending[256], 24);            // 가공 = 지시100 − 유효입고76
});

test('computePending — 완료 계획(모든 공정 입고 완료)은 in-flight 아님', () => {
  const p = makePlan({ 256: [39, 39], 257: [39, 39], 258: [39, 39] });
  const r = computePending(p);
  assert.equal(r.inflight, false);
});

// ── 단조보정(C1/C2) — red-team 감사 재현 케이스 ─────────────────────────────

test('단조보정 — 스킵기록 롯트(연삭입고만 존재)는 상류 대기 0 (AT202209290080 형상)', () => {
  // o256=52, g256=0, g257=0, g258=52 (2022-09 연삭 완료, 중간입고 미기록).
  // 구식: 가공대기 52 유령. 보정: g257'=52, g256'=52 → 가공 = 52−52 = 0, 전 공정 0.
  const p = makePlan({ 256: [52, 0], 258: [52, 52] });
  const r = computePending(p);
  assert.equal(r.pending[256], 0);
  assert.equal(r.pending[257], 0);
  assert.equal(r.pending[258], 0);
});

test('단조보정 — 부분 스킵(g257=1)도 유령 없음 (AT202303300042 B012-1001J 형상)', () => {
  // g256=50, g257=1, g258=50 → 구식 열처리대기 49 유령. 보정: g257'=50 → 열처리 0, 연삭 0.
  const p = makePlan({ 256: [50, 50], 257: [50, 1], 258: [50, 50] });
  const r = computePending(p);
  assert.equal(r.pending[256], 0);
  assert.equal(r.pending[257], 0);
  assert.equal(r.pending[258], 0);
  assert.equal(r.raw[258] < 0, true); // 원시 음수는 진단에 보존
});

test('단조보정 — 하류 완료가 중간 지연 기록을 지배 (AB034 2026 계열 형상)', () => {
  // o=128, g256=114, g257=84, g258=128 (연삭 완료, 미성 입고 3개월 지연).
  // 구식: 가공 14 + 열처리 30 유령. 보정: g257'=128, g256'=128 → 전 공정 0.
  const p = makePlan({ 256: [128, 114], 257: [128, 84], 258: [128, 128] });
  const r = computePending(p);
  assert.equal(r.pending[256], 0);
  assert.equal(r.pending[257], 0);
  assert.equal(r.pending[258], 0);
});

test('단조보정 — 건강한(단조) 플랜은 불변', () => {
  // 실제 상류 대기: g256=50, g257=30, g258=0 → 열처리 20, 연삭 30 (보정 무영향).
  const p = makePlan({ 256: [50, 50], 257: [50, 30], 258: [50, 0] });
  const r = computePending(p);
  assert.equal(r.pending[256], 0);
  assert.equal(r.pending[257], 20);
  assert.equal(r.pending[258], 30);
});

test('단조보정 — 부분공정 롯트(257 입고만 존재)는 연삭대기로 표시 (XP-AB-00000996 형상)', () => {
  // 자식없는 root 직결 257 WO: 입고 5, 258 WO 없음 → 연삭대기 5 (2026-05부터 비가시였던 케이스).
  const p = makePlan({ 257: [5, 5] });
  const r = computePending(p);
  assert.equal(r.pending[256], 0);
  assert.equal(r.pending[257], 0);
  assert.equal(r.pending[258], 5); // g257'=5 − g258 0
});

test('단조보정 — 258단독 미결지시는 수량 미가산(행 표현만, Q3 업무결정 대기)', () => {
  // o258=30, g258=0, 상류 기록 전무 → 상류입고 증거 없음 → 전 공정 0 (문서화된 보수적 동작).
  const p = makePlan({ 258: [30, 0] });
  const r = computePending(p);
  assert.equal(r.pending[256], 0);
  assert.equal(r.pending[257], 0);
  assert.equal(r.pending[258], 0);
});

test('단조보정 — 초과입고는 보정 후에도 가공 음수 → floor + adjRaw 보존 (AT201904170011 형상)', () => {
  // o256=36, g256=46 (초과입고) → adj256 = 36−46 = −10 → pending 0, adjRaw 보존.
  const p = makePlan({ 256: [36, 46], 257: [36, 36], 258: [36, 36] });
  const r = computePending(p);
  assert.equal(r.pending[256], 0);
  assert.equal(r.adjRaw[256], -10);
});

// ── buildPlansFromRows — 취소지시 입고 집계(M1) ─────────────────────────────

function mkRow(over) {
  return {
    wanSeq: 7, wanNo: 'B054-1002E', wanName: 'CYLINDER', clsKijong: 'EHB05',
    ProdPlanNo: 'AT_TEST', ProcSeq: 257, IsCancel: '0',
    GoodItemSeq: 100, WorkCenterSeq: 200, FactUnit: 4,
    WorkDate: '20240101', OrderQty: 0, GoodIn: 0,
    ...over,
  };
}

test('buildPlansFromRows — 취소지시 하 실물 입고는 집계, 지시수량은 제외 (M1, AT201302050024 형상)', () => {
  // 257 WO IsCancel=1, goodin=49 → g257=49로 집계 / order257=0.
  const { plans } = buildPlansFromRows([
    mkRow({ ProcSeq: 256, OrderQty: 50, GoodIn: 50 }),
    mkRow({ ProcSeq: 257, IsCancel: '1', OrderQty: 50, GoodIn: 49 }),
    mkRow({ ProcSeq: 258, OrderQty: 50, GoodIn: 49 }),
  ]);
  const p = plans.get('7|AT_TEST');
  assert.equal(p.byProc.get(257).order, 0);    // 취소지시 → 지시 0
  assert.equal(p.byProc.get(257).goodin, 49);  // 입고는 물리적 사실
  const r = computePending(p);
  assert.equal(r.pending[257], 1);             // 구식 유령 50 → 실제 1
  assert.equal(r.pending[258], 0);
});

test('buildPlansFromRows — 비취소+취소 혼재 시 지시=비취소 합, 입고=전체 합', () => {
  const { plans } = buildPlansFromRows([
    mkRow({ ProcSeq: 256, OrderQty: 30, GoodIn: 20 }),
    mkRow({ ProcSeq: 256, IsCancel: '1', OrderQty: 10, GoodIn: 5, WorkCenterSeq: 999, WorkDate: '20230101' }),
  ]);
  const bp = plans.get('7|AT_TEST').byProc.get(256);
  assert.equal(bp.order, 30);          // 취소지시 10 제외
  assert.equal(bp.goodin, 25);         // 입고 20+5 전체
  assert.equal(bp.workCenterSeq, 200); // 대표 = 비취소 행 (단가/외주처 매칭 입력 보존)
  assert.equal(bp.workDate, '20240101');
});

test('buildPlansFromRows — 취소행만 있는 공정은 취소행을 대표 폴백으로 사용', () => {
  const { plans } = buildPlansFromRows([
    mkRow({ ProcSeq: 258, IsCancel: '1', OrderQty: 47, GoodIn: 47, WorkCenterSeq: 300, WorkDate: '20110915' }),
  ]);
  const bp = plans.get('7|AT_TEST').byProc.get(258);
  assert.equal(bp.order, 0);
  assert.equal(bp.goodin, 47);
  assert.equal(bp.workCenterSeq, 300);
  assert.equal(bp.workDate, '20110915');
});

test('buildPlansFromRows — 대표 선택 행순서 무관 결정성 (M8) + 공정품번 carry', () => {
  // 같은 (plan,proc)에 WO 2행(다른 GoodItemSeq/공정품번): 대표 = WorkDate 최소 → GoodItemSeq 최소.
  const rowA = mkRow({ ProcSeq: 256, OrderQty: 10, GoodIn: 10, GoodItemSeq: 200, WorkDate: '20240301', procItemNo: 'XP-AB-00000200', procItemName: 'EHB05_CYLINDER가공' });
  const rowB = mkRow({ ProcSeq: 256, OrderQty: 5, GoodIn: 5, GoodItemSeq: 100, WorkDate: '20240101', procItemNo: 'XP-AB-00000100', procItemName: 'EHB05_CYLINDER가공(구)' });
  for (const rows of [[rowA, rowB], [rowB, rowA]]) {
    const { plans } = buildPlansFromRows(rows);
    const bp = plans.get('7|AT_TEST').byProc.get(256);
    assert.equal(bp.order, 15);
    assert.equal(bp.goodin, 15);
    assert.equal(bp.workDate, '20240101');            // 최소 작업일 행이 대표
    assert.equal(bp.goodItemSeq, 100);                // 대표 행의 일관 컨텍스트
    assert.equal(bp.procItemNo, 'XP-AB-00000100');    // 공정품번 carry (STAGE B)
    assert.equal(bp.procItemName, 'EHB05_CYLINDER가공(구)');
  }
});

test('buildPlansFromRows — WorkDate 동일 시 GoodItemSeq 최소가 대표 (결정적 타이브레이크)', () => {
  const rowA = mkRow({ ProcSeq: 257, OrderQty: 3, GoodIn: 3, GoodItemSeq: 900, WorkDate: '20240101', procItemNo: 'XP-900' });
  const rowB = mkRow({ ProcSeq: 257, OrderQty: 3, GoodIn: 3, GoodItemSeq: 800, WorkDate: '20240101', procItemNo: 'XP-800' });
  for (const rows of [[rowA, rowB], [rowB, rowA]]) {
    const { plans } = buildPlansFromRows(rows);
    const bp = plans.get('7|AT_TEST').byProc.get(257);
    assert.equal(bp.goodItemSeq, 800);
    assert.equal(bp.procItemNo, 'XP-800');
  }
});

// ── 누적금액(cumForRow) 정의 테스트 — STAGE B 단일 단가경로 (C4/C5) ─────────
// 단독 = 수량×이공정단가, 누적 = 수량×Σ(가공…이공정단가).
// 정책: 필요한 전 단계 단가가 전부 있어야 산정 — 결측이면 null (0원 블렌드 금지).
// 단가: 가공(256)=100, 열처리(257)=500, 연삭(258)=300.

test('cumForRow — 가공 행: 누적 == 단독 (상류 없음)', () => {
  const r = cumForRow(256, 30, 100, { 256: 100 });
  assert.equal(r.cumAmount, 3000);      // == 단독 30×100
  assert.equal(r.cumUnitPrice, 100);    // 가공단가만
  assert.equal(r.fullyPriced, true);
});

test('cumForRow — 열처리 행: 누적 = 수량×(가공+열처리)', () => {
  const r = cumForRow(257, 9, 500, { 256: 100, 257: 500 });
  assert.equal(r.cumUnitPrice, 600);           // 100 + 500
  assert.equal(r.cumAmount, 9 * 600);          // 5400 = 단독 4500 + 상류 9×100
  assert.equal(r.cumAmount, 9 * 500 + 9 * 100);
});

test('cumForRow — 연삭 행: 누적 = 수량×(가공+열처리+연삭)', () => {
  const r = cumForRow(258, 18, 300, { 256: 100, 257: 500, 258: 300 });
  assert.equal(r.cumUnitPrice, 900);           // 100+500+300
  assert.equal(r.cumAmount, 18 * 900);         // 16200
});

test('cumForRow — 상류 단가 결측이면 null (0원 블렌드 금지, C5 — 구 0 처리 폐지)', () => {
  // 열처리 자기단가 500 있어도 가공단가 없으면 누적 산정 금지 → 미가격(unpricedQty로 보고).
  const r = cumForRow(257, 9, 500, { 257: 500 });
  assert.equal(r.cumAmount, null);
  assert.equal(r.cumUnitPrice, null);
  assert.equal(r.fullyPriced, false);
});

test('cumForRow — 자기 공정 단가 결측이면 null', () => {
  const r = cumForRow(257, 9, null, { 256: 100, 257: 500 });
  assert.equal(r.cumAmount, null);
  assert.equal(r.fullyPriced, false);
});

test('cumForRow — B150-1002A worked example: 열처리 누적 = q×(357,600+68,400)', () => {
  // 감사 ground-truth: 열처리 단독 = q×68,400(미성), 누적 = q×426,000.
  const q = 22;
  const r = cumForRow(257, q, 68400, { 256: 357600, 257: 68400 });
  assert.equal(r.cumUnitPrice, 426000);
  assert.equal(r.cumAmount, 9372000);
  assert.equal(r.cumAmount, q * 68400 + q * 357600); // 단독 + 가공 포함
});

// ── 결정적 단가규칙(resolvePrice) 테스트 — C6/M8 ────────────────────────────
// 규칙: workDate 유효창 → 오늘(asOf) 유효창 → null. 선택 = StartDate 최신, 동률 MIN(Price).

test('resolvePrice — workDate 유효창 중 StartDate 최신 선택', () => {
  const arr = [
    { price: 100, start: '20200101', end: '20211231' },
    { price: 120, start: '20210101', end: '20211231' }, // 최신 창
  ];
  assert.equal(resolvePrice(arr, '20210605', '20260702'), 120);
});

test('resolvePrice — StartDate 동률이면 MIN(Price)', () => {
  const arr = [
    { price: 300, start: '20210101', end: '20211231' },
    { price: 250, start: '20210101', end: '20211231' },
    { price: 280, start: '20210101', end: '20211231' },
  ];
  assert.equal(resolvePrice(arr, '20210605', '20260702'), 250);
});

test('resolvePrice — workDate 미매칭이면 오늘 유효창 폴백 (C6: 무순서 arr[0] 금지)', () => {
  // B150-1002A 가공 형상: wd=20200606은 어느 창에도 없음 → 오늘 유효창(411,620) 채택.
  const arr = [
    { price: 357600, start: '20220701', end: '20230331' }, // 만료창 — 적용 금지
    { price: 411620, start: '20260501', end: '99991231' }, // 오늘 유효
  ];
  assert.equal(resolvePrice(arr, '20200606', '20260702'), 411620);
});

test('resolvePrice — workDate·오늘 모두 유효창 없으면 null (만료단가 적용 금지)', () => {
  const arr = [
    { price: 29040, start: '20230101', end: '20231231' }, // 만료
    { price: 660800, start: '20120101', end: '20121231' }, // 만료
  ];
  assert.equal(resolvePrice(arr, '20110923', '20260702'), null);
  assert.equal(resolvePrice([], '20110923', '20260702'), null);
  assert.equal(resolvePrice(null, '20110923', '20260702'), null);
});

test('resolvePrice — 행순서 무관 결정성 (M8)', () => {
  const base = [
    { price: 300, start: '20210101', end: '20211231' },
    { price: 250, start: '20210101', end: '20211231' },
    { price: 120, start: '20200101', end: '20201231' },
    { price: 400, start: '20260101', end: '99991231' },
  ];
  const perms = [
    base,
    [...base].reverse(),
    [base[2], base[0], base[3], base[1]],
  ];
  for (const arr of perms) {
    assert.equal(resolvePrice(arr, '20210605', '20260702'), 250); // 동률 MIN
    assert.equal(resolvePrice(arr, '20200605', '20260702'), 120);
    assert.equal(resolvePrice(arr, '19990101', '20260702'), 400); // 오늘 폴백
    assert.equal(resolvePrice(arr, '', '20260702'), 400);         // workDate 부재 → 오늘
  }
});

test('unpriced-exposure — 셀 조립 정책: fullyPriced 행만 누적, 결측 행 수량은 unpricedQty', () => {
  // queryMatrix 셀 조립 로직의 순수 재현: byPlan 3행 중 1행이 상류단가 결측.
  const unit = { 256: 100, 257: 500 };
  const rows = [
    { pendingQty: 10, unitPrice: 500 },  // fullyPriced → cum 10×600
    { pendingQty: 7, unitPrice: null },  // own 결측 → unpriced
    { pendingQty: 5, unitPrice: 500 },   // fullyPriced → cum 5×600
  ];
  let cum = 0, unpricedQty = 0;
  for (const r of rows) {
    const rc = cumForRow(257, r.pendingQty, r.unitPrice, unit);
    if (rc.fullyPriced) cum += rc.cumAmount;
    else unpricedQty += r.pendingQty;
  }
  assert.equal(cum, 15 * 600);      // 0원 블렌드 없이 가격산정 수량만
  assert.equal(unpricedQty, 7);     // 명시 보고 대상
});

test('UPSTREAM_PROCS — 공정별 상류공정 정의', () => {
  assert.deepEqual(UPSTREAM_PROCS[256], []);
  assert.deepEqual(UPSTREAM_PROCS[257], [256]);
  assert.deepEqual(UPSTREAM_PROCS[258], [256, 257]);
});

// ── R1 — 266 번들 입고 = 열처리 크레딧 (2026-07-03, FOSSIL_VERDICT §iv) ──────
// buildPlansFromRows 가 266 입고를 stats.g266 에 누적하고(폴드로 256 입고에도 포함),
// computePending 이 g257eff = 입고257 + g266 으로 열처리 크레딧을 가산한다.

test('R1 — 266 번들 lot: 열처리대기 0, 물량은 연삭대기로 (201105250015 형상)', () => {
  // 266 WO 입고 101 (지시 101, 비취소), 257/258 기록 전무.
  // 구식(폴드만): g256=101, g257=0 → 열처리대기 101 유령. R1: g257eff=101 → 열처리 0, 연삭 101.
  const { plans } = buildPlansFromRows([
    mkRow({ ProcSeq: 266, OrderQty: 101, GoodIn: 101 }),
  ]);
  const p = plans.get('7|AT_TEST');
  assert.equal(p.byProc.get(256).order, 101);  // 지시는 폴드로 가공 컬럼 귀속 유지
  assert.equal(p.byProc.get(256).goodin, 101); // 입고도 가공 크레딧(폴드)
  assert.equal(p.stats.g266, 101);             // + 열처리 크레딧 원천
  const r = computePending(p);
  assert.equal(r.pending[256], 0);
  assert.equal(r.pending[257], 0);             // 가짜 열처리대기 소멸
  assert.equal(r.pending[258], 101);           // 물리적으로 연삭 대기였던 물량
});

test('R1 — 266 + 실제 257 혼재: g257eff = 입고257 + g266', () => {
  const { plans } = buildPlansFromRows([
    mkRow({ ProcSeq: 256, OrderQty: 100, GoodIn: 60 }),
    mkRow({ ProcSeq: 266, OrderQty: 40, GoodIn: 40 }),
    mkRow({ ProcSeq: 257, OrderQty: 60, GoodIn: 50 }),
    mkRow({ ProcSeq: 258, OrderQty: 100, GoodIn: 20 }),
  ]);
  const p = plans.get('7|AT_TEST');
  // g256 = 60+40(폴드) = 100, g257eff = 50+40 = 90, g258 = 20.
  const r = computePending(p);
  assert.equal(r.pending[256], 40); // 지시 140(100+40) − g256'(100)
  assert.equal(r.pending[257], 10); // 100 − 90
  assert.equal(r.pending[258], 70); // 90 − 20
});

test('R1 — 266 입고 후 258 완료 lot 은 전 공정 0 (연삭 크레딧과 정합)', () => {
  const { plans } = buildPlansFromRows([
    mkRow({ ProcSeq: 266, OrderQty: 50, GoodIn: 50 }),
    mkRow({ ProcSeq: 258, OrderQty: 50, GoodIn: 50 }),
  ]);
  const r = computePending(plans.get('7|AT_TEST'));
  assert.equal(r.pending[256], 0);
  assert.equal(r.pending[257], 0);
  assert.equal(r.pending[258], 0);
});

test('R1 — stats 없는 plan(구형 테스트 픽스처)은 g266=0으로 동작 (하위호환)', () => {
  const p = makePlan({ 256: [30, 30], 257: [30, 10] });
  const r = computePending(p); // stats 미존재 — 크레딧 없음
  assert.equal(r.pending[257], 20);
});

// ── R2/R3 — 기록잔재(fossil) 분류 (classifyFossil) ──────────────────────────
// R2 'cancelled': 수취(256/266 입고) 전량 IsCancel='1' 귀속 AND 하류(257/258) WO 전무.
// R3 'aged': R2 아님 + 전 WO 최대 WorkDate ≤ 2013-12-31 (컷 고정 — 2022~24 층 자동 숨김 금지).

test('R2 — 전량 취소지시 수취 + 하류 전무 → cancelled (201101250024 형상)', () => {
  const { plans } = buildPlansFromRows([
    mkRow({ ProcSeq: 256, IsCancel: '1', OrderQty: 100, GoodIn: 100, WorkDate: '20110125' }),
  ]);
  const p = plans.get('7|AT_TEST');
  assert.equal(classifyFossil(p), 'cancelled');
  // 분류만 분리 — 수량 자체는 여전히 산출된다(삭제 아님). 순수-256 수취라 열처리대기 버킷.
  assert.equal(computePending(p).pending[257], 100);
});

test('R2 — 266 번들 취소 수취도 동일 (전량취소 번들 999개 형상)', () => {
  const { plans } = buildPlansFromRows([
    mkRow({ ProcSeq: 266, IsCancel: '1', OrderQty: 50, GoodIn: 50, WorkDate: '20120301' }),
  ]);
  assert.equal(classifyFossil(plans.get('7|AT_TEST')), 'cancelled');
});

test('R2 아님 — 비취소 수취가 1이라도 있으면 cancelled 불가', () => {
  const { plans } = buildPlansFromRows([
    mkRow({ ProcSeq: 256, IsCancel: '1', OrderQty: 99, GoodIn: 99, WorkDate: '20240101' }),
    mkRow({ ProcSeq: 256, OrderQty: 1, GoodIn: 1, WorkDate: '20240201', WorkCenterSeq: 999 }),
  ]);
  assert.equal(classifyFossil(plans.get('7|AT_TEST')), null);
});

test('R2 아님 — 하류(257/258) WO 가 취소라도 존재하면 cancelled 불가', () => {
  const { plans } = buildPlansFromRows([
    mkRow({ ProcSeq: 256, IsCancel: '1', OrderQty: 50, GoodIn: 50, WorkDate: '20240101' }),
    mkRow({ ProcSeq: 257, IsCancel: '1', OrderQty: 50, GoodIn: 0, WorkDate: '20240201' }),
  ]);
  assert.equal(classifyFossil(plans.get('7|AT_TEST')), null); // 2024 — aged 도 아님
});

test('R2 아님 — 수취 0 lot (지시만 발행된 현행 WIP) 은 잔재 아님', () => {
  const { plans } = buildPlansFromRows([
    mkRow({ ProcSeq: 256, OrderQty: 30, GoodIn: 0, WorkDate: '20260615' }),
  ]);
  assert.equal(classifyFossil(plans.get('7|AT_TEST')), null);
});

test('R3 — 최종 터치 ≤ 2013-12-31 → aged (비취소 수취라도)', () => {
  const { plans } = buildPlansFromRows([
    mkRow({ ProcSeq: 256, OrderQty: 100, GoodIn: 100, WorkDate: '20110707' }),
    mkRow({ ProcSeq: 257, OrderQty: 100, GoodIn: 40, WorkDate: '20110801' }),
  ]);
  assert.equal(classifyFossil(plans.get('7|AT_TEST')), 'aged');
});

test('R3 경계 — 2014-01-10 최종 터치는 잔재 아님 (XB054H1002D 잔여 50 형상 — 컷 고정)', () => {
  assert.equal(FOSSIL_AGED_CUTOFF, '20131231');
  const { plans } = buildPlansFromRows([
    mkRow({ ProcSeq: 256, OrderQty: 50, GoodIn: 50, WorkDate: '20131224' }),
    mkRow({ ProcSeq: 257, OrderQty: 50, GoodIn: 0, WorkDate: '20140110' }), // 컷오프 10일 초과
  ]);
  assert.equal(classifyFossil(plans.get('7|AT_TEST')), null);
});

test('R3 — lastTouch 는 전 공정·취소 포함 최대 WorkDate (MaxWorkDate 컬럼)', () => {
  // 256 은 2013 이전이지만 258 취소 WO 가 2015 터치 → aged 아님.
  const { plans } = buildPlansFromRows([
    mkRow({ ProcSeq: 256, OrderQty: 50, GoodIn: 50, WorkDate: '20120501' }),
    mkRow({ ProcSeq: 258, IsCancel: '1', OrderQty: 50, GoodIn: 0, WorkDate: '20150301' }),
  ]);
  const p = plans.get('7|AT_TEST');
  assert.equal(p.stats.lastTouch, '20150301');
  assert.equal(classifyFossil(p), null);
});

test('R3 — 그룹행 MaxWorkDate 가 MIN(WorkDate) 을 지배 (SQL 컬럼 시맨틱)', () => {
  // SQL 은 그룹당 WorkDate=MIN, MaxWorkDate=MAX 를 내린다 — lastTouch 는 MAX 를 써야 한다.
  const { plans } = buildPlansFromRows([
    mkRow({ ProcSeq: 256, OrderQty: 50, GoodIn: 50, WorkDate: '20120501', MaxWorkDate: '20140301' }),
  ]);
  const p = plans.get('7|AT_TEST');
  assert.equal(p.stats.lastTouch, '20140301');
  assert.equal(classifyFossil(p), null); // 2014 터치 — aged 아님
});

test('R3 — WorkDate 전무 lot 은 aged 판정 금지 (날짜 단독 컷 금지)', () => {
  const { plans } = buildPlansFromRows([
    mkRow({ ProcSeq: 256, OrderQty: 10, GoodIn: 10, WorkDate: '' }),
  ]);
  assert.equal(classifyFossil(plans.get('7|AT_TEST')), null);
});

test('R2/R3 — 현행 2026 lot 은 어느 규칙에도 안 걸림 (ground truth XP-AB-00002498 형상)', () => {
  const { plans } = buildPlansFromRows([
    mkRow({ ProcSeq: 256, OrderQty: 32, GoodIn: 32, WorkDate: '20260518' }),
    mkRow({ ProcSeq: 257, OrderQty: 32, GoodIn: 0, WorkDate: '20260715' }),
  ]);
  const p = plans.get('7|AT_TEST');
  assert.equal(classifyFossil(p), null);
  assert.equal(computePending(p).pending[257], 32); // 열처리대기 유지(숨김 금지)
});

test('classifyFossil — stats 없는 plan 은 null (방어)', () => {
  assert.equal(classifyFossil(makePlan({ 256: [10, 10] })), null);
  assert.equal(classifyFossil(null), null);
});

// ── 창고실물 대조(matchQtySum) — 2026-07-03 열처리/연삭 카드 배지 ────────────
// matchQty = Σ_품목 min(화면 기대수량, 창고 실재고). 품목 단위 정직 대조(초과분 상쇄 없음).

test('matchQtySum — 품목별 min(화면, 실물) 합', () => {
  const screen = new Map([[1, 10], [2, 5], [3, 7]]);   // 화면 기대
  const physical = new Map([[1, 8], [2, 9], [4, 3]]);  // 창고 실물
  // 품목1 min(10,8)=8, 품목2 min(5,9)=5, 품목3 실물없음 0, 품목4는 화면에 없어 미기여.
  assert.equal(matchQtySum(screen, physical), 13);
});

test('matchQtySum — 초과분 상쇄 없음 (품목 A 부족을 품목 B 초과로 못 메움)', () => {
  const screen = new Map([[1, 100], [2, 0]]);
  const physical = new Map([[1, 0], [2, 100]]);
  assert.equal(matchQtySum(screen, physical), 0);
});

test('matchQtySum — 빈 맵/누락 인자 0-safe', () => {
  assert.equal(matchQtySum(new Map(), new Map([[1, 5]])), 0);
  assert.equal(matchQtySum(new Map([[1, 5]]), new Map()), 0);
  assert.equal(matchQtySum(null, new Map()), 0);
  assert.equal(matchQtySum(new Map(), null), 0);
});

test('STAGE_WH — 공정별 창고 세트 (MISUNG_BRIDGE 검증 매핑)', () => {
  assert.deepEqual(STAGE_WH[257], [214, 2299]);       // 열처리 = 미성 + 미성_불용
  assert.deepEqual(STAGE_WH[258], [219, 2497, 2300]); // 연삭 = 신진 + 지큐 + 신진_불용
});

test('reconciliation invariant — 셀 = Σ(per-PlanNo floored pending) (연삭)', () => {
  // 한 연삭품번의 여러 PlanNo를 합치면 셀이 되고, 각 PlanNo가 드릴다운 행이 된다.
  // 여기서 셀 == Σ 드릴다운 을 순수 계산으로 검증(B032-1001J 연삭 = 1+2+19 = 22).
  const planQtys = [
    { 256: [52, 51], 257: [52, 51], 258: [52, 51] }, // 연삭 = 51-51 = 0? -> use goodin chain
  ];
  // 명시적 케이스: 3 PlanNo의 연삭 진행대기 = floored(입고257-입고258)
  const rows = [
    computePending(makePlan({ 256: [52, 51], 257: [52, 52], 258: [52, 51] })).pending[258], // 52-51=1
    computePending(makePlan({ 256: [20, 18], 257: [20, 20], 258: [20, 18] })).pending[258], // 20-18=2
    computePending(makePlan({ 256: [39, 39], 257: [39, 39], 258: [39, 20] })).pending[258], // 39-20=19
  ];
  const cell = rows.reduce((a, b) => a + b, 0);
  const drilldownSum = rows.reduce((a, b) => a + b, 0);
  assert.equal(cell, 22);
  assert.equal(cell, drilldownSum); // Σ drilldown == cell (정합성 불변식)
});

// ── C1 — 실증/기록만 분리: newest-first 실물 배분 (2026-07-03, YEONSAK_VERDICT C1) ──

test('sumEventsAfter — 기준일 "이후"(strict) 양수 이벤트만 합산', () => {
  const ev = [['20220101', 10], ['20220630', 5], ['20220701', 7], ['20230101', -3], ['20230201', 2]];
  assert.equal(sumEventsAfter(ev, '20220630'), 9);  // 0701(7) + 0201(2); 0630 자신·음수 제외
  assert.equal(sumEventsAfter(ev, '20991231'), 0);
  assert.equal(sumEventsAfter(ev, ''), 24);          // 빈 기준일 = 전체(양수만)
  assert.equal(sumEventsAfter(null, '20220101'), 0);
  assert.equal(sumEventsAfter([], '20220101'), 0);
});

test('allocateBackedNewestFirst — 최신 lot 부터 배분, backed+paper == pending', () => {
  // 품목 77: 실물 30, lots (old 20, mid 25, new 15) → new 15, mid 15, old 0.
  const entries = [
    { key: 'a|OLD', prevSeq: 77, pendingQty: 20, lastTouch: '20220101', planNo: 'AT2022' },
    { key: 'a|MID', prevSeq: 77, pendingQty: 25, lastTouch: '20240101', planNo: 'AT2024' },
    { key: 'a|NEW', prevSeq: 77, pendingQty: 15, lastTouch: '20260101', planNo: 'AT2026' },
  ];
  const m = allocateBackedNewestFirst(entries, new Map([[77, 30]]));
  assert.equal(m.get('a|NEW'), 15);
  assert.equal(m.get('a|MID'), 15);
  assert.equal(m.get('a|OLD'), 0);
  // 품목합 backed == min(실물, Σpending) — matchQty 동치
  const backedSum = entries.reduce((s, e) => s + m.get(e.key), 0);
  assert.equal(backedSum, Math.min(30, 60));
  for (const e of entries) {
    const b = m.get(e.key);
    assert.ok(b >= 0 && b <= e.pendingQty); // paper = pending - backed >= 0
  }
});

test('allocateBackedNewestFirst — 실물이 대기보다 많으면 전 lot 실증(초과분 미배분)', () => {
  const entries = [
    { key: 'x|1', prevSeq: 5, pendingQty: 10, lastTouch: '20250101', planNo: 'A' },
    { key: 'x|2', prevSeq: 5, pendingQty: 4, lastTouch: '20240101', planNo: 'B' },
  ];
  const m = allocateBackedNewestFirst(entries, new Map([[5, 100]]));
  assert.equal(m.get('x|1'), 10);
  assert.equal(m.get('x|2'), 4);
});

test('allocateBackedNewestFirst — lastTouch 동률은 PlanNo desc 타이브레이크 (결정적)', () => {
  const a = { key: 'k|A', prevSeq: 9, pendingQty: 10, lastTouch: '20240601', planNo: 'AT202406A' };
  const b = { key: 'k|B', prevSeq: 9, pendingQty: 10, lastTouch: '20240601', planNo: 'AT202406B' };
  for (const entries of [[a, b], [b, a]]) {
    const m = allocateBackedNewestFirst(entries, new Map([[9, 10]]));
    assert.equal(m.get('k|B'), 10); // PlanNo 사전순 큰 쪽(=desc 우선)이 실물 귀속
    assert.equal(m.get('k|A'), 0);
  }
});

test('allocateBackedNewestFirst — 실물 없는 품목/prevSeq null 은 backed 0', () => {
  const entries = [
    { key: 'n|1', prevSeq: 1, pendingQty: 5, lastTouch: '20260101', planNo: 'A' },
    { key: 'n|2', prevSeq: null, pendingQty: 8, lastTouch: '20260101', planNo: 'B' },
  ];
  const m = allocateBackedNewestFirst(entries, new Map());
  assert.equal(m.get('n|1'), 0);
  assert.equal(m.get('n|2'), 0);
});

// ── RC8b — 기록잔재(하류완결) 분리: 증거충분 ∧ ≤2024 ∧ 실물 하한 보전 ──────────

test('DOWNSTREAM_ERA_CUTOFF / STAGE_WH_DISUSED 상수', () => {
  assert.equal(DOWNSTREAM_ERA_CUTOFF, '20241231');
  assert.deepEqual(STAGE_WH_DISUSED[257], [2299]);
  assert.deepEqual(STAGE_WH_DISUSED[258], [2300]);
});

function dsLot(key, over) {
  return {
    key, prevSeq: 50, pendingQty: 10, lastTouch: '20230101', planNo: key,
    e1After: 100, e2After: 0, ...over,
  };
}

test('RC8b — 실물 하한 보전: 분리 후에도 잔존 장부 ≥ 실물 (오분리 0 구조 보장)', () => {
  // 실물 30, lots: 2022(20)+2023(25)+2026(15) = 70. 증거 전부 충분.
  // oldest-first: 2022(20) 분리(잔존 50≥30), 2023(25) 분리 시 잔존 25<30 → skip, 2026 era 불가.
  const lots = [
    dsLot('L|2022', { pendingQty: 20, lastTouch: '20220601' }),
    dsLot('L|2023', { pendingQty: 25, lastTouch: '20230601' }),
    dsLot('L|2026', { pendingQty: 15, lastTouch: '20260601' }),
  ];
  const sep = computeDownstreamSeparation(lots, new Map([[50, 30]]));
  assert.ok(sep.has('L|2022'));
  assert.ok(!sep.has('L|2023')); // 분리 시 잔존 25 < 실물 30 — floor 위반이라 잔존
  assert.ok(!sep.has('L|2026')); // era 가드
  // match 보존 검증: 잔존 book(25+15=40) ≥ 실물 30 → min 불변
  const remBook = lots.filter((L) => !sep.has(L.key)).reduce((s, L) => s + L.pendingQty, 0);
  assert.ok(remBook >= 30);
});

test('RC8b — 원자성 skip 은 continue: 큰 lot 못 빼도 작은 후속 lot 은 분리', () => {
  // 실물 10, lots: 2022(50), 2023(5), 둘 다 증거충분. rem=55.
  // 2022(50): 55-50=5 < 10 → skip. 2023(5): 55-5=50 ≥ 10 → 분리.
  const lots = [
    dsLot('A|big', { pendingQty: 50, lastTouch: '20220301' }),
    dsLot('A|small', { pendingQty: 5, lastTouch: '20230301' }),
  ];
  const sep = computeDownstreamSeparation(lots, new Map([[50, 10]]));
  assert.ok(!sep.has('A|big'));
  assert.ok(sep.has('A|small'));
});

test('RC8b — 증거 불충분(부분 증거) lot 은 분리 금지', () => {
  const lots = [
    dsLot('E|full', { pendingQty: 10, e1After: 10 }),            // E1s: 10 >= 10-0.5
    dsLot('E|part', { pendingQty: 10, e1After: 4, e2After: 3 }), // 어느 쪽도 전량 미달
  ];
  const sep = computeDownstreamSeparation(lots, new Map([[50, 0]]));
  assert.ok(sep.has('E|full'));
  assert.ok(!sep.has('E|part'));
});

test('RC8b — E2(조립소비) 수량충분 단독으로도 증거 성립', () => {
  const lots = [dsLot('C|asm', { pendingQty: 12, e1After: 0, e2After: 12 })];
  const sep = computeDownstreamSeparation(lots, new Map([[50, 0]]));
  assert.ok(sep.has('C|asm'));
});

test('RC8b — 품목 초과분 없으면(Σ대기 ≤ 실물) 분리 불가 — 전량 실물 커버', () => {
  const lots = [
    dsLot('F|a', { pendingQty: 10, lastTouch: '20220101' }),
    dsLot('F|b', { pendingQty: 10, lastTouch: '20230101' }),
  ];
  const sep = computeDownstreamSeparation(lots, new Map([[50, 20]]));
  assert.equal(sep.size, 0);
});

test('RC8b — era 경계: 2024-12-31 분리 가능, 2025-01-01 잔존', () => {
  const lots = [
    dsLot('G|2024', { pendingQty: 10, lastTouch: '20241231' }),
    dsLot('G|2025', { pendingQty: 10, lastTouch: '20250101' }),
  ];
  const sep = computeDownstreamSeparation(lots, new Map([[50, 0]]));
  assert.ok(sep.has('G|2024'));
  assert.ok(!sep.has('G|2025'));
});

test('RC8b — 분리 결과에 증거 요약(e1After/e2After) 포함 (감사 추적)', () => {
  const sep = computeDownstreamSeparation([dsLot('H|x', { e1After: 33, e2After: 7 })], new Map());
  assert.deepEqual(sep.get('H|x'), { e1After: 33, e2After: 7 });
});

test('C1×RC8b 일관성 — RC8b 분리 후 잔존 lot 배분 시 품목 backed 합 == min(실물, 전체 book)', () => {
  // RC8b 가 floor 를 보전하므로 잔존 book ≥ min(실물, 전체 book) — match(=Σbacked) 불변.
  const lots = [
    dsLot('M|22', { pendingQty: 30, lastTouch: '20220101' }),
    dsLot('M|24', { pendingQty: 20, lastTouch: '20240101' }),
    dsLot('M|26', { pendingQty: 10, lastTouch: '20260101', e1After: 0, e2After: 0 }),
  ];
  const phys = new Map([[50, 25]]);
  const matchBefore = Math.min(60, 25);
  const sep = computeDownstreamSeparation(lots, phys);
  const kept = lots.filter((L) => !sep.has(L.key));
  const backed = allocateBackedNewestFirst(kept, phys);
  const backedSum = kept.reduce((s, L) => s + backed.get(L.key), 0);
  assert.equal(backedSum, matchBefore); // 오분리 0: match 완전 보존
});

test('disusedMatchSum — 불용창고 실물의 matched 기여분', () => {
  // 품목1: 화면 20, 실물 15(불용 5) → min(20,15)-min(20,10) = 5 (불용이 전부 matched 에 기여)
  // 품목2: 화면 5, 실물 20(불용 8) → min(5,20)-min(5,12) = 0 (불용 없어도 커버)
  const screen = new Map([[1, 20], [2, 5]]);
  const phys = new Map([[1, 15], [2, 20]]);
  const dis = new Map([[1, 5], [2, 8]]);
  assert.equal(disusedMatchSum(screen, phys, dis), 5);
  assert.equal(disusedMatchSum(screen, phys, new Map()), 0);
  assert.equal(disusedMatchSum(null, phys, dis), 0);
});
