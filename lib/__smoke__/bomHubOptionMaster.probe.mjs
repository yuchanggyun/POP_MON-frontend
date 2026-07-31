// READ-ONLY 회귀·동등성 게이트: 화면10 사양옵션마스터 입력 (2003488).
// 실행: node lib/__smoke__/bomHubOptionMaster.probe.mjs  (frontend/ 에서, :3000 필요)
//
// 이 화면 고유 검증:
//   ① 🔴 **형제 화면과 다르다** — 2003489/2003490 은 SS2Query 가 캐시 테이블을 DELETE+INSERT 하지만
//      2003488 은 그 경로가 없다. 그 전제가 깨지면(SP 가 바뀌면) 이 화면은 즉시 쓰기 화면이 된다.
//      → 쓰기 SP 미등재를 계약으로 고정한다.
//   ② ★★ 블록명 함정 — 시트 973 은 DataBlock5 인데 SP 는 **DataBlock3** 을 읽는다.
//   ③ 옵션 SP 봉투에는 **BizUnit 이 없다** — SpecSeq+SpecSerl 로만 건다.
import { getPool } from '../db.mjs';
import {
  querySpecs, queryStructure, queryOptions, buildOptionFields, buildStructureFields,
} from '../bomHubOptionMaster.mjs';
import { STRUCTURE_COLUMNS, OPTION_COLUMNS } from '../bomHubOptionMasterCodes.mjs';
import { SP_WHITELIST, assertWhitelisted } from '../ksXml.mjs';

const BASE = process.env.BASE || 'http://localhost:3000';
const API = '/api/bom-hub-option-master';
let pass = 0;
const fails = [];
function check(label, cond, detail = '') {
  if (cond) { pass++; console.log(`  PASS  ${label}`); }
  else { fails.push(`${label}${detail ? ' — ' + detail : ''}`); console.log(`  FAIL  ${label}  ${detail}`); }
}
const get = async (p) => (await fetch(BASE + API + p)).json();

const pool = await getPool();
console.log('DB :', process.env.DB_HOST + ':' + process.env.DB_PORT, '/', process.env.DB_NAME);
console.log('');

// ── 1. SP 계약 (블록명 함정 포함) ────────────────────────────────────────────
console.log('[1] SP 계약 + 쓰기 SP 차단');
{
  check('EVDM_SPDSpecStructureQuery 엔트리 고정',
    JSON.stringify(SP_WHITELIST.EVDM_SPDSpecStructureQuery) === JSON.stringify({ serviceSeq: 2002727, block: 'DataBlock3', pgmSeq: 2003488 }),
    JSON.stringify(SP_WHITELIST.EVDM_SPDSpecStructureQuery));
  check('★OptionMasterQuery 블록이 DataBlock3 (시트 973 의 DataBlock5 가 아니다)',
    SP_WHITELIST.EVDM_SPDSpecOrderInfoOptionMasterQuery?.block === 'DataBlock3',
    JSON.stringify(SP_WHITELIST.EVDM_SPDSpecOrderInfoOptionMasterQuery));

  // 🔴 형제 화면의 캐시 재적재 SP 는 절대 등재되면 안 된다
  const FORBIDDEN = [
    'EVDM_SPDSpecOrderInfoItemQuery',        // 2003490 SS2Query — 4화면 공유, DELETE+INSERT
    'EVDM_SPDSpecOrderInfoOptionItemQuery',  // 2003489 SS2Query — DELETE+INSERT
    'EVDM_SPDSpecOrderInfoOptionMasterSave', // 2003488 쓰기
    'EVDM_SPDSpecStructureSave',
    'EVDM_SPDSpecOrderInfoSave',
  ];
  for (const sp of FORBIDDEN) {
    check(`⛔ ${sp} 미등재`, !(sp in SP_WHITELIST));
    let threw = false;
    try { assertWhitelisted(sp); } catch { threw = true; }
    check(`⛔ ${sp} 호출 거부`, threw);
  }
}
console.log('');

// ── 2. 봉투 계약 ─────────────────────────────────────────────────────────────
console.log('[2] 봉투 계약');
{
  check('structure 봉투 2필드',
    JSON.stringify(Object.keys(buildStructureFields({ BizUnit: 2, SpecSeq: 1 }))) === JSON.stringify(['BizUnit', 'SpecSeq']));
  check('★options 봉투에 BizUnit 이 없다 (SpecSeq+SpecSerl 만)',
    JSON.stringify(Object.keys(buildOptionFields({ SpecSeq: 1, SpecSerl: 1, BizUnit: 2 }))) === JSON.stringify(['SpecSeq', 'SpecSerl']));
  check('화이트리스트 밖 키 제거', !('Evil' in buildOptionFields({ SpecSeq: 1, SpecSerl: 1, Evil: 1 })));
}
console.log('');

// ── 3. 표본 + 가드 ───────────────────────────────────────────────────────────
console.log('[3] 표본 선정 · API 가드');
// ⚠ 옵션마스터는 운영 전체에서 **3개 SpecSeq 에만** 존재한다(831행). 사업부문 하나만 훑으면
//   "옵션 0건" 이 나오고 계약 오류로 오인하게 된다 — 초판이 실제로 그랬다(BizUnit=2 만 봤다).
//   그래서 사업부문을 여러 개 훑어 **옵션이 실제로 있는 표본**까지 내려간다.
const BIZ_CANDIDATES = [1, 2, 5];
let BIZ = null, SPEC = null, stRows = [];
let specs = { rows: [] };
outer:
for (const bu of BIZ_CANDIDATES) {
  const sp = await querySpecs(pool, { BizUnit: bu });
  if (!sp.rows.length) continue;
  if (!specs.rows.length) { specs = sp; BIZ = bu; }
  for (const s of [...sp.rows].sort((a, b) => a.SpecSeq - b.SpecSeq)) {
    const r = await queryStructure(pool, { BizUnit: bu, SpecSeq: s.SpecSeq });
    if (!r.rows.length) continue;
    // 옵션이 하나라도 달린 사양구조를 우선한다
    for (const row of r.rows.slice(0, 80)) {
      const o = await queryOptions(pool, { SpecSeq: row.SpecSeq, SpecSerl: row.SpecSerl });
      if (o.rows.length) { BIZ = bu; SPEC = s.SpecSeq; stRows = r.rows; break outer; }
    }
    if (!SPEC) { BIZ = bu; SPEC = s.SpecSeq; stRows = r.rows; } // 최소한 상세는 확보
  }
}
check('사양구조 목록 비어 있지 않다', specs.rows.length > 0, `${specs.rows.length}건`);
check('★사양 상세 실데이터 표본 확보 (공허 통과 방지)', stRows.length > 0, `${stRows.length}행`);
console.log(`  BizUnit=${BIZ} SpecSeq=${SPEC} / 상세 ${stRows.length}행`);
{
  const a = await get(`/structure?BizUnit=${BIZ}`);
  check('structure — SpecSeq 누락 → BAD_PARAM', a.ok === false && a.code === 'BAD_PARAM');
  const b = await get(`/options?SpecSeq=${SPEC}`);
  check('options — SpecSerl 누락 → BAD_PARAM', b.ok === false && b.code === 'BAD_PARAM');
  check('POST 는 405', (await (await fetch(`${BASE}${API}/specs?BizUnit=${BIZ}`, { method: 'POST' })).json()).code === 'METHOD');
}
console.log('');

// ── 4. 동등성 ────────────────────────────────────────────────────────────────
console.log('[4] 조회 동등성 (전셀)');
{
  const web = await get(`/structure?BizUnit=${BIZ}&SpecSeq=${SPEC}`);
  check('웹 응답 ok', web.ok === true, JSON.stringify(web).slice(0, 70));
  check('행수 일치', web.data.rows.length === stRows.length, `${web.data.rows.length} vs ${stRows.length}`);
  let cells = 0, diff = 0;
  for (let i = 0; i < Math.min(stRows.length, web.data.rows.length); i++)
    for (const k of Object.keys(stRows[i])) {
      cells++;
      const x = stRows[i][k], y = web.data.rows[i][k];
      const xs = x instanceof Date ? x.toISOString() : x;
      if (JSON.stringify(xs) !== JSON.stringify(y)) diff++;
    }
  console.log(`  (대조 셀 ${cells.toLocaleString()} / 불일치 ${diff})`);
  check('전셀 일치', diff === 0, String(diff));
  check('출력 컬럼 12개가 그리드 정의와 일치',
    JSON.stringify(web.meta.columns) === JSON.stringify(STRUCTURE_COLUMNS.map((c) => c.field)), String(web.meta.columns?.length));
}
console.log('');

// ── 5. ★옵션 드릴 (블록명이 맞아야 결과가 나온다) ────────────────────────────
console.log('[5] 옵션마스터 드릴 — 블록명이 틀리면 조용한 0행이 된다');
{
  let hit = null;
  for (const r of stRows.slice(0, 120)) {
    const o = await queryOptions(pool, { SpecSeq: r.SpecSeq, SpecSerl: r.SpecSerl });
    if (o.rows.length) { hit = { r, o }; break; }
  }
  check('★옵션이 실제로 반환되는 표본이 있다 (0건 통과 봉쇄)', !!hit,
    hit ? '' : '60행을 훑어도 0건 — 블록명(DataBlock3)이 틀렸을 수 있다');
  if (hit) {
    console.log(`  (SpecSeq=${hit.r.SpecSeq} SpecSerl=${hit.r.SpecSerl} → ${hit.o.rows.length}건)`);
    check('반환행의 SpecSerl 이 입력과 같다',
      hit.o.rows.every((x) => Number(x.SpecSerl) === Number(hit.r.SpecSerl)), String(hit.o.rows[0]?.SpecSerl));
    const web = await get(`/options?SpecSeq=${hit.r.SpecSeq}&SpecSerl=${hit.r.SpecSerl}`);
    check('웹 행수 일치', web.ok && web.data.rows.length === hit.o.rows.length, `${web.data?.rows?.length} vs ${hit.o.rows.length}`);
    check('옵션 컬럼 6개가 그리드 정의와 일치',
      JSON.stringify(web.meta.columns) === JSON.stringify(OPTION_COLUMNS.map((c) => c.field)));
  }
}
console.log('');

// ── 6. 정렬 결정성 · READ-ONLY canary ────────────────────────────────────────
console.log('[6] 정렬 결정성 · canary');
{
  const a = await queryStructure(pool, { BizUnit: BIZ, SpecSeq: SPEC });
  const b = await queryStructure(pool, { BizUnit: BIZ, SpecSeq: SPEC });
  const k = (r) => r.rows.map((x) => `${x.SpecSeq}|${x.SpecSerl}`).join('\n');
  check('2회 실행 행 순서 동일', k(a) === k(b));

  // 형제 화면이 갈아엎는 바로 그 캐시 테이블들을 감시한다 — 이 화면은 건드리면 안 된다.
  const TABLES = ['Evdm_TPDSpecOptionMaster', 'Evdm_TPDSpecOptionItem', 'Evdm_TPDSpecOrderInfoItem', 'Evdm_TPDSpecD'];
  const countOf = async (t) => {
    try { return (await pool.request().query(`SELECT COUNT(*) AS n FROM dbo.${t} WITH(NOLOCK)`)).recordset[0].n; }
    catch { return null; }
  };
  const before = {};
  for (const t of TABLES) before[t] = await countOf(t);
  await queryStructure(pool, { BizUnit: BIZ, SpecSeq: SPEC });
  for (const r of stRows.slice(0, 5)) await queryOptions(pool, { SpecSeq: r.SpecSeq, SpecSerl: r.SpecSerl });
  let measured = 0;
  for (const t of TABLES) {
    const after = await countOf(t);
    if (before[t] === null || after === null) { check(`${t} 카나리 측정 가능`, false, '조회 불가'); continue; }
    measured++;
    check(`${t} delta 0 (${before[t].toLocaleString()}행)`, before[t] === after, `${before[t]} -> ${after}`);
  }
  check('카나리 측정 >= 3', measured >= 3, `${measured}종`);
}
console.log('');

console.log('='.repeat(70));
console.log(`PASS ${pass} / FAIL ${fails.length}`);
if (fails.length) for (const f of fails) console.log('  FAIL ' + f);
else console.log('전건 PASS');
process.exit(fails.length ? 1 : 0);
