// READ-ONLY 회귀 테스트: BOMHub 진행현황_EVDM(2003568) — 탭 2개 화면.
// 실행: node lib/__smoke__/bomHubProgress.probe.mjs   (frontend/ 에서, 서버가 :3000 에 떠 있어야 함)
//
// 이 화면 고유 검증 2가지:
//   ① **SpecSeq 필수** — SP WHERE 가 0 을 "전체"로 받지 않아 0 이면 항상 0행이다.
//      조사 중 내가 실제로 이 함정에 빠져 0행 원인을 한참 찾았다. 계약으로 못박는다.
//   ② **탭별 응답 형태가 다르다** — Tab1 단일 결과셋 / Tab2 희소행렬 3결과셋.
import { getPool } from '../db.mjs';
import {
  queryProgressTab1, queryProgressTab2, toProgressEnvelope,
  PROGRESS_FIELDS, SP_TAB1, SP_TAB2, QUERY_TIMEOUT_MS,
} from '../bomHubProgress.mjs';
import { SP_WHITELIST } from '../ksXml.mjs';

const BASE = process.env.BASE || 'http://localhost:3000';
let pass = 0;
const fails = [];
function check(label, cond, detail = '') {
  if (cond) { pass++; console.log(`  PASS  ${label}`); }
  else { fails.push(`${label}${detail ? ' — ' + detail : ''}`); console.log(`  FAIL  ${label}  ${detail}`); }
}

// 운영 실측 표본: BU5/2002028 → Tab1 307행 0.35초 · Tab2 307행 1.5초
const BIZ = 5, SPEC = 2002028, SPEC2 = 2002026;

const pool = await getPool();
console.log('DB:', process.env.DB_HOST + ':' + process.env.DB_PORT, '/', process.env.DB_NAME);
console.log('API:', BASE);
console.log('');

// ── 1. SP 등록·봉투 계약 ────────────────────────────────────────────────────────
console.log('[1] SP 등록 및 봉투 계약');
{
  for (const [sp, label] of [[SP_TAB1, 'Tab1'], [SP_TAB2, 'Tab2']]) {
    const m = SP_WHITELIST[sp];
    check(`${label} SP 화이트리스트 등록`, !!m, sp);
    check(`${label} serviceSeq === 2002728 (고정 기대값)`, m?.serviceSeq === 2002728, String(m?.serviceSeq));
    check(`${label} block === 'DataBlock3' (고정 기대값)`, m?.block === 'DataBlock3', String(m?.block));
    check(`${label} pgmSeq === 2003568 (고정 기대값)`, m?.pgmSeq === 2003568, String(m?.pgmSeq));
  }
  check('입력 6필드 (고정 기대값)',
    JSON.stringify(PROGRESS_FIELDS) === JSON.stringify(['BizUnit', 'SpecSeq', 'ModelSeq', 'FDate', 'TDate', 'EndYN']),
    PROGRESS_FIELDS.join(','));
  // ★ EndYN 은 '' 를 보내면 SP 조건이 양쪽 다 거짓이 되어 0행이 된다
  check("EndYN 기본 '0' (원본 '' → '0' 직렬화)", toProgressEnvelope({ BizUnit: BIZ }).EndYN === '0');
  check("EndYN 에 '' 를 넣어도 '0' 으로 교정된다",
    toProgressEnvelope({ BizUnit: BIZ, EndYN: '' }).EndYN === '0');
  check('화이트리스트 밖 키는 봉투에서 제거된다', !('Evil' in toProgressEnvelope({ BizUnit: BIZ, Evil: 1 })));
}
console.log('');

// ── 2. 🔴 SpecSeq 필수 — 이 화면 최대 함정 ────────────────────────────────────
console.log('[2] SpecSeq 필수성 (SP WHERE 가 0 을 전체로 받지 않는다)');
{
  const zero = await queryProgressTab1(pool, { BizUnit: BIZ, SpecSeq: 0 });
  const real = await queryProgressTab1(pool, { BizUnit: BIZ, SpecSeq: SPEC });
  console.log(`  (SpecSeq=0 → ${zero.rows.length}행 / SpecSeq=${SPEC} → ${real.rows.length}행)`);
  check('SpecSeq=0 이면 0행 — "전체 조회"가 되지 않는다', zero.rows.length === 0, `${zero.rows.length}행`);
  check('실제 SpecSeq 면 결과가 나온다', real.rows.length > 0, `${real.rows.length}행`);
}
console.log('');

// ── 3. Tab1 결과 계약 ──────────────────────────────────────────────────────────
console.log('[3] Tab1 진행현황 — 단일 결과셋 32열');
{
  const s = Date.now();
  const r = await queryProgressTab1(pool, { BizUnit: BIZ, SpecSeq: SPEC });
  const ms = Date.now() - s;
  console.log(`  (실측 ${r.rows.length}행 / ${r.columns.length}열 / ${ms}ms)`);
  check('컬럼 32개 (원본 그리드 주 시트와 동수, 고정 기대값)', r.columns.length === 32, `${r.columns.length}개`);
  // 업무 핵심 — 단계별 미처리 건수 8종
  for (const c of ['PDCnt', 'PDBomCnt', 'POCnt', 'POReqQty', 'ApproReqQty', 'POQty', 'DelvQty', 'DelvInQty']) {
    check(`미처리 건수 컬럼 ${c}`, r.columns.includes(c));
  }
  check('호기 식별 컬럼(SerialNo/ModelName) 존재',
    r.columns.includes('SerialNo') && r.columns.includes('ModelName'));
  check('20초 안에 끝난다 (실측 0.27~1.7초, 최악 사례 12.6초)', ms < 20000, `${ms}ms`);
}
console.log('');

// ── 4. Tab2 희소행렬 계약 ─────────────────────────────────────────────────────
console.log('[4] Tab2 금액합계 — 희소행렬 3결과셋');
{
  const r = await queryProgressTab2(pool, { BizUnit: BIZ, SpecSeq: SPEC });
  console.log(`  (실측 ${r.stats.colCount}열 × ${r.stats.rowCount}행 / 셀 ${r.stats.cellCount} / 밀도 ${r.stats.density}%)`);
  check('행(호기)이 1건 이상', r.rows.length > 0, `${r.rows.length}행`);
  check('열 정의가 존재한다', r.columns.length > 0, `${r.columns.length}열`);
  check('행 객체 = {rowIdx,modelSeq,modelName,serialNo}',
    r.rows.every((x) => ['rowIdx', 'modelSeq', 'modelName', 'serialNo'].every((k) => k in x)));
  check('셀은 [rowIdx,colIdx,amt] 3원소 배열', r.cells.every((c) => Array.isArray(c) && c.length === 3));
  check('셀 금액이 숫자다', r.cells.every(([, , v]) => typeof v === 'number' && Number.isFinite(v)));
  check('셀 좌표가 행/열 인덱스 범위 안에 있다',
    (() => { const cs = new Set(r.columns.map((c) => c.colIdx)); const rs = new Set(r.rows.map((x) => x.rowIdx));
      return r.cells.every(([ri, ci]) => rs.has(ri) && cs.has(ci)); })());
  check('density 가 0~100', r.stats.density >= 0 && r.stats.density <= 100, `${r.stats.density}%`);
}
console.log('');

// ── 5. 결정성 ──────────────────────────────────────────────────────────────────
console.log('[5] 결정성 (동일 입력 2회)');
{
  const a = await queryProgressTab1(pool, { BizUnit: BIZ, SpecSeq: SPEC2 });
  const b = await queryProgressTab1(pool, { BizUnit: BIZ, SpecSeq: SPEC2 });
  const k = (o) => JSON.stringify(o.rows.map((r) => [r.OrderInfoSeq, r.SerialNo]));
  check('Tab1 행 순서가 2회 동일', k(a) === k(b), `${a.rows.length} vs ${b.rows.length}행`);
}
console.log('');

// ── 6. API 가드 ────────────────────────────────────────────────────────────────
console.log('[6] API 가드');
{
  const get = async (qs) => (await (await fetch(`${BASE}/api/bom-hub-progress/list${qs}`)).json());
  const cases = [
    ['Tab1 정상', `?bizUnit=${BIZ}&specSeq=${SPEC}`, 'ok'],
    ['Tab2 정상', `?tab=2&bizUnit=${BIZ}&specSeq=${SPEC}`, 'ok'],
    ['★ specSeq 누락 → 400', `?bizUnit=${BIZ}`, 'SPEC_REQUIRED'],
    ['★ tab2 specSeq 누락 → 400', `?tab=2&bizUnit=${BIZ}`, 'SPEC_REQUIRED'],
    ['bizUnit 누락 → 400', `?specSeq=${SPEC}`, 'BAD_PARAM'],
    ['INT32 초과 → 400', `?bizUnit=${BIZ}&specSeq=2147483648`, 'BAD_PARAM'],
    ['tab 오류 → 400', `?bizUnit=${BIZ}&specSeq=${SPEC}&tab=9`, 'BAD_TAB'],
    ['날짜 형식 오류 → 400', `?bizUnit=${BIZ}&specSeq=${SPEC}&fDate=2026-07-01`, 'BAD_DATE'],
    ['기간 역방향 → 400', `?bizUnit=${BIZ}&specSeq=${SPEC}&fDate=20260731&tDate=20260701`, 'BAD_RANGE'],
  ];
  for (const [label, qs, expect] of cases) {
    const j = await get(qs);
    const got = j.ok ? 'ok' : j.code;
    check(label, got === expect, `기대 ${expect} / 실제 ${got}`);
  }
  const t1 = await get(`?bizUnit=${BIZ}&specSeq=${SPEC}`);
  const t2 = await get(`?tab=2&bizUnit=${BIZ}&specSeq=${SPEC}`);
  check('Tab1 응답에 tab:1 과 rows 가 있다', t1.tab === 1 && Array.isArray(t1.data?.rows));
  check('Tab2 응답에 tab:2 와 columns/rows/cells 가 있다',
    t2.tab === 2 && !!t2.data?.columns && !!t2.data?.rows && !!t2.data?.cells);
  check('Tab2 meta 에 colCount/rowCount/cellCount/density',
    ['colCount', 'rowCount', 'cellCount', 'density'].every((k) => k in (t2.meta ?? {})));
  // endYN 이 실제로 결과를 바꾸는가 (''를 보내면 0행이 되는 함정의 반대 검증)
  const on = await get(`?bizUnit=${BIZ}&specSeq=${SPEC}&endYN=1`);
  check('endYN=1 이 결과를 줄인다 (출하완료제외가 실제로 걸린다)',
    on.ok && t1.ok && on.meta.rowCount < t1.meta.rowCount,
    `ON=${on.meta?.rowCount} OFF=${t1.meta?.rowCount}`);
}
console.log('');

// ── 7. 화면 표시 계약 ───────────────────────────────────────────────────────────
console.log('[7] 화면 표시 계약');
{
  const fs = await import('node:fs/promises');
  const src = await fs.readFile(new URL('../../pages/bom-hub-progress/index.js', import.meta.url), 'utf8');
  const g = src.match(/TAB1_COLS\s*=\s*\[([\s\S]*?)\n\];/);
  const keys = g ? [...g[1].matchAll(/key:\s*'([^']+)'/g)].map((x) => x[1]) : null;
  const hid = g ? [...g[1].matchAll(/key:\s*'([^']+)'[^}]*hid:\s*true/g)].map((x) => x[1]) : null;
  check('TAB1_COLS 32열 (원본 주 시트 실측, 고정 기대값)', keys?.length === 32, `${keys?.length}`);
  // 원본 ControlKey='HID' 실측 8열 — 추측하지 않는다
  const HID_EXPECTED = ['SpecSeq', 'OrderInfoSeq', 'ModelSeq', 'Certi1', 'Certi2', 'Certi2Name', 'FileSeq'];
  check('숨김열이 원본 HID 를 포함한다 (고정 기대값)',
    hid && HID_EXPECTED.every((k) => hid.includes(k)), hid ? `${hid.length}개` : '-');
  check('탭 2개가 화면에 있다', /진행현황/.test(src) && /금액합계/.test(src));
  check('SpecSeq 미선택 시 조회를 막는다', /canQuery/.test(src) && /specSeq/.test(src));
  check("endYN 을 항상 명시 전송한다 (''를 보내면 0행)", /endYN\s*\?\s*'1'\s*:\s*'0'/.test(src));
  check('타임아웃이 배선되어 있고 풀 전역(60s)보다 짧다',
    QUERY_TIMEOUT_MS > 0 && QUERY_TIMEOUT_MS < 60000, `${QUERY_TIMEOUT_MS}ms`);
}
console.log('');

console.log('─'.repeat(60));
console.log(`PASS ${pass} / FAIL ${fails.length}`);
if (fails.length) fails.forEach((f) => console.log('  ✗ ' + f));
await pool.close();
process.exit(fails.length ? 1 : 0);
