// frontend/lib/matOutView.test.mjs — 자재출고 조회 화면 표시 로직 단위 테스트
// 실행: node --test lib/matOutView.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import {
  TABS, findTab, fmtYmd, fmtNum, fmtBool, toYmd, defaultRange, buildQueryString,
} from './matOutView.mjs';
import { FIELD_SPEC, COLUMNS } from './matOut.mjs';

/** 탭 id → 서버 FIELD_SPEC 키. 두 곳에서 쓰므로 한 벌만 둔다. */
const KIND = {
  'req-list': 'reqList',
  'req-item-list': 'reqItemList',
  'proc-item-list': 'procItemList',
  'proc-good-list': 'procGoodList',
  'osp-mat-delv-req-list': 'ospMatDelvReqList',
  'sfc-mat-progress-list': 'sfcMatProgressList',
};

test('탭 6종이 원본 화면 PgmSeq와 1:1 대응한다', () => {
  assert.deepStrictEqual(TABS.map((t) => t.origin),
    ['5369', '1037', '1039', '4013', '1036', '4544']);
  assert.deepStrictEqual(TABS.map((t) => t.id),
    ['req-list', 'req-item-list', 'proc-item-list',
      'proc-good-list', 'osp-mat-delv-req-list', 'sfc-mat-progress-list']);
});

test('탭의 조회조건 키가 전부 서버 화이트리스트(FIELD_SPEC)에 존재한다', () => {
  for (const t of TABS) {
    const spec = FIELD_SPEC[KIND[t.id]];
    assert.ok(spec, `${t.id} FIELD_SPEC 없음`);
    assert.ok(spec.fields[t.dateFrom], `${t.id} ${t.dateFrom} 미등록`);
    assert.ok(spec.fields[t.dateTo], `${t.id} ${t.dateTo} 미등록`);
    for (const f of t.texts) {
      assert.ok(spec.fields[f.key], `${t.id} 조건 ${f.key}가 서버에서 무시됨`);
    }
  }
});

test('findTab: 미지의 id는 첫 탭으로 폴백', () => {
  assert.strictEqual(findTab('proc-item-list').origin, '1039');
  assert.strictEqual(findTab('없는탭').origin, '5369');
  assert.strictEqual(findTab(undefined).origin, '5369');
});

test('fmtYmd: 8자리만 변환, 그 외는 원본 유지', () => {
  assert.strictEqual(fmtYmd('20250122'), '2025-01-22');
  assert.strictEqual(fmtYmd('        '), '');
  assert.strictEqual(fmtYmd(null), '');
  assert.strictEqual(fmtYmd('2025-01-22'), '2025-01-22');
});

test('fmtNum: 0과 빈값은 공백, 소수는 4자리까지', () => {
  assert.strictEqual(fmtNum(1234567), '1,234,567');
  assert.strictEqual(fmtNum(0), '');
  assert.strictEqual(fmtNum(null), '');
  assert.strictEqual(fmtNum(''), '');
  assert.strictEqual(fmtNum('12.5'), '12.5');
  assert.strictEqual(fmtNum('abc'), 'abc');
});

test('fmtBool: 체크박스형 1/0 → Y/공백 (원본 CellType=4 대응)', () => {
  assert.strictEqual(fmtBool('1'), 'Y');
  assert.strictEqual(fmtBool(1), 'Y');
  assert.strictEqual(fmtBool('Y'), 'Y');
  assert.strictEqual(fmtBool('0'), '');
  assert.strictEqual(fmtBool(0), '');
  assert.strictEqual(fmtBool(null), '');
  assert.strictEqual(fmtBool(''), '');
});

test('bool 표시는 1036의 확정·중단뿐 — 기존 탭 표시 동작 무변경', () => {
  const found = Object.entries(COLUMNS)
    .flatMap(([kind, cols]) => cols.filter((c) => c.bool).map((c) => `${kind}.${c.key}`));
  assert.deepStrictEqual(found.sort(), ['ospMatDelvReqList.IsCfm', 'ospMatDelvReqList.IsStop']);
});

test('toYmd: date input 값에서 하이픈 제거', () => {
  assert.strictEqual(toYmd('2025-01-31'), '20250131');
  assert.strictEqual(toYmd(''), '');
  assert.strictEqual(toYmd(undefined), '');
});

test('defaultRange: 당월 1일 ~ 지정일', () => {
  const r = defaultRange(new Date(2026, 6, 28));
  assert.deepStrictEqual(r, { from: '2026-07-01', to: '2026-07-28' });
});

test('buildQueryString: 기간은 항상 싣고 빈 조건은 제외', () => {
  const tab = findTab('req-list');
  const qs = buildQueryString(tab, { from: '2025-01-01', to: '2025-01-31' }, {
    OutReqNo: '202501010001', WorkOrderNo: '   ', ProdPlanNo: '',
  });
  const p = new URLSearchParams(qs);
  assert.strictEqual(p.get('ReqDate'), '20250101');
  assert.strictEqual(p.get('ReqDateTo'), '20250131');
  assert.strictEqual(p.get('OutReqNo'), '202501010001');
  assert.strictEqual(p.has('WorkOrderNo'), false);
  assert.strictEqual(p.has('ProdPlanNo'), false);
});

test('buildQueryString: 탭 정의 밖 키는 실리지 않는다', () => {
  const tab = findTab('req-list');
  const p = new URLSearchParams(
    buildQueryString(tab, { from: '2025-01-01', to: '2025-01-31' }, { CompanySeq: '9', ItemName: '볼트' }));
  assert.strictEqual(p.has('CompanySeq'), false);
  assert.strictEqual(p.has('ItemName'), false); // req-list 탭에는 자재명 조건이 없다
});

test('buildQueryString: 탭마다 날짜 파라미터명이 다르다(출고일 vs 요청일)', () => {
  const p = new URLSearchParams(
    buildQueryString(findTab('proc-item-list'), { from: '2025-01-01', to: '2025-01-31' }, {}));
  assert.strictEqual(p.get('MatOutDate'), '20250101');
  assert.strictEqual(p.get('MatOutDateTo'), '20250131');
  assert.strictEqual(p.has('ReqDate'), false);
});

test('buildQueryString: 1036은 외주발주일(PODateFr/To) 축을 쓴다', () => {
  const p = new URLSearchParams(
    buildQueryString(findTab('osp-mat-delv-req-list'), { from: '2026-07-01', to: '2026-07-29' }, {}));
  assert.strictEqual(p.get('PODateFr'), '20260701');
  assert.strictEqual(p.get('PODateTo'), '20260729');
  assert.strictEqual(p.has('ReqDate'), false);
  assert.strictEqual(p.has('MatOutDate'), false);
});

test('buildQueryString: 4544는 작업지시일(WorkOrderDate/To) 축을 쓴다', () => {
  const p = new URLSearchParams(
    buildQueryString(findTab('sfc-mat-progress-list'), { from: '2026-07-01', to: '2026-07-29' }, {}));
  assert.strictEqual(p.get('WorkOrderDate'), '20260701');
  assert.strictEqual(p.get('WorkOrderDateTo'), '20260729');
  // 작업일(WorkDate)은 보조 조건이라 기본 조회에는 실리지 않는다.
  assert.strictEqual(p.has('WorkDate'), false);
});

test('buildQueryString: 4013 작업지시번호는 WorkOrderNo_Q 로 실린다', () => {
  const p = new URLSearchParams(
    buildQueryString(findTab('proc-good-list'), { from: '2026-07-01', to: '2026-07-29' },
      { WorkOrderNo_Q: 'FE202607010001' }));
  assert.strictEqual(p.get('WorkOrderNo_Q'), 'FE202607010001');
  assert.strictEqual(p.has('WorkOrderNo'), false);
});
