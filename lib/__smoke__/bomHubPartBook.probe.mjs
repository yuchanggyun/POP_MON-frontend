// READ-ONLY 회귀·동등성 게이트: 화면2 BOMHub-파트북관리 (2003520).
// 실행: node lib/__smoke__/bomHubPartBook.probe.mjs   (frontend/ 에서, 서버가 :3000 에 떠 있어야 함)
//
// 이 화면 고유 검증:
//   ① ★★ **블록명이 그리드와 다르다** — 원본 Lua 가 ChangeDataBlockName() 으로 바꿔 보낸다.
//      시트 1048=DataBlock2 인데 SP 는 DataBlock1, 시트 1051=DataBlock3 인데 SP 는 DataBlock2.
//      그리드를 따라가면 **예외 없이 0행**이 된다. 화이트리스트 값을 계약으로 못박는다.
//   ② `SubQuery.@ItemNo` 는 **PARENT_PART_NO(상위품번)** 에 매칭된다 — 이름과 대상이 다르다.
//   ③ 쓰기 SP 3종 미등재 — 웹 계정이 sysadmin 이라 DB 는 막아 주지 않는다.
import { getPool } from '../db.mjs';
import {
  querySpecs, queryOrderInfos, queryPartBook, queryFiles, queryPartBookSub,
  buildPartBookFields, buildSubFields, buildFileFields,
} from '../bomHubPartBook.mjs';
import { PARTBOOK_COLUMNS, PARTBOOK_SUB_COLUMNS, ROW_CAP } from '../bomHubPartBookCodes.mjs';
import { SP_WHITELIST, assertWhitelisted } from '../ksXml.mjs';

const BASE = process.env.BASE || 'http://localhost:3000';
const API = '/api/bom-hub-partbook';
let pass = 0;
const fails = [];
function check(label, cond, detail = '') {
  if (cond) { pass++; console.log(`  PASS  ${label}`); }
  else { fails.push(`${label}${detail ? ' — ' + detail : ''}`); console.log(`  FAIL  ${label}  ${detail}`); }
}
const get = async (p) => (await fetch(BASE + API + p)).json();

const pool = await getPool();
console.log('DB :', process.env.DB_HOST + ':' + process.env.DB_PORT, '/', process.env.DB_NAME, '/ user', process.env.DB_USER);
console.log('API:', BASE);
console.log('');

// ── 1. ★블록명 계약 + 쓰기 SP 차단 ───────────────────────────────────────────
console.log('[1] SP 계약 — 블록명이 그리드와 다르다 / 쓰기 SP 차단');
{
  const want = {
    Evdm_SPDSpecBomPartBookQuery: { serviceSeq: 2003007, block: 'DataBlock1', pgmSeq: 2003520 },
    EVDM_TPDSpecBomPartBook_FileQuery: { serviceSeq: 2003007, block: 'DataBlock1', pgmSeq: 2003520 },
    Evdm_SPDSpecBomPartBookSubQuery: { serviceSeq: 2003007, block: 'DataBlock2', pgmSeq: 2003520 },
  };
  for (const [sp, w] of Object.entries(want)) {
    check(`${sp} 엔트리 고정`, JSON.stringify(SP_WHITELIST[sp]) === JSON.stringify(w),
      JSON.stringify(SP_WHITELIST[sp]));
  }
  // 그리드 DataBlock 을 그대로 쓰면 안 된다는 것을 명시적으로 고정
  check('★PartBookQuery 블록이 DataBlock1 (시트의 DataBlock2 가 아니다)',
    SP_WHITELIST.Evdm_SPDSpecBomPartBookQuery?.block === 'DataBlock1');
  check('★SubQuery 블록이 DataBlock2 (시트의 DataBlock3 가 아니다)',
    SP_WHITELIST.Evdm_SPDSpecBomPartBookSubQuery?.block === 'DataBlock2');

  for (const sp of ['Evdm_SPDSpecBomPartBookSave', 'EVDM_TPDSpecBomPartBook_FileSave']) {
    check(`⛔ ${sp} 미등재`, !(sp in SP_WHITELIST));
    let threw = false;
    try { assertWhitelisted(sp); } catch { threw = true; }
    check(`⛔ ${sp} 호출 거부`, threw);
  }
}
console.log('');

// ── 2. 표본 선정 — 파트북이 실제로 있는 수주를 찾는다 ────────────────────────
console.log('[2] 표본 선정 (파트북 실데이터가 있는 수주, 결정적)');
const BIZ = 2;
const specs = await querySpecs(pool, { BizUnit: BIZ });
check('사양구조 목록 비어 있지 않다', specs.rows.length > 0, `${specs.rows.length}건`);

let SPEC = null, OI = null, pbRows = [];
outer:
for (const s of [...specs.rows].sort((a, b) => a.SpecSeq - b.SpecSeq)) {
  const ois = await queryOrderInfos(pool, { BizUnit: BIZ, SpecSeq: s.SpecSeq });
  for (const o of ois.rows.slice(0, 12)) {
    const r = await queryPartBook(pool, { BizUnit: BIZ, OrderInfoSeq: o.OrderInfoSeq, ModelSeq: o.ModelSeq, SerialNo: o.SerialNo });
    if (r.rows.length) { SPEC = s.SpecSeq; OI = o.OrderInfoSeq; pbRows = r.rows; break outer; }
  }
}
check('★파트북 실데이터가 있는 표본을 찾았다 (공허 통과 방지)', pbRows.length > 0, `${pbRows.length}행`);
console.log(`  BizUnit=${BIZ} SpecSeq=${SPEC} OrderInfoSeq=${OI} / 파트북 ${pbRows.length}행`);
console.log('');

// ── 3. 가드 ───────────────────────────────────────────────────────────────────
console.log('[3] API 가드');
{
  for (const [q, why] of [
    [`?BizUnit=${BIZ}`, 'OrderInfoSeq 누락'],
    [`?OrderInfoSeq=${OI}`, 'BizUnit 누락'],
    [`?BizUnit=${BIZ}&OrderInfoSeq=0`, 'OrderInfoSeq=0'],
  ]) {
    const r = await get(`/partbook${q}`);
    check(`${why} → BAD_PARAM`, r.ok === false && r.code === 'BAD_PARAM', JSON.stringify(r).slice(0, 70));
  }
  const s1 = await get(`/sub?BizUnit=${BIZ}&FigNo=X`);
  check('sub — ItemNo 누락 → BAD_PARAM', s1.ok === false && s1.code === 'BAD_PARAM');
  const s2 = await get(`/sub?BizUnit=${BIZ}&ItemNo=X`);
  check('sub — FigNo 누락 → BAD_PARAM', s2.ok === false && s2.code === 'BAD_PARAM');
  check('POST 는 405', (await (await fetch(`${BASE}${API}/specs?BizUnit=${BIZ}`, { method: 'POST' })).json()).code === 'METHOD');
  check('봉투 4필드 고정 (partbook)',
    JSON.stringify(Object.keys(buildPartBookFields({ BizUnit: BIZ, OrderInfoSeq: OI })))
      === JSON.stringify(['BizUnit', 'ModelSeq', 'SerialNo', 'OrderInfoSeq']));
  check('봉투 3필드 고정 (sub)',
    JSON.stringify(Object.keys(buildSubFields({ BizUnit: BIZ, ItemNo: 'A', FigNo: 'F' })))
      === JSON.stringify(['BizUnit', 'ItemNo', 'FigNo']));
  check('화이트리스트 밖 키 제거',
    !('Evil' in buildFileFields({ BizUnit: BIZ, OrderInfoSeq: OI, SpecSeq: SPEC, Evil: 1 })));
}
console.log('');

// ── 4. 조회 동등성 — 직접 vs 웹 전셀 ─────────────────────────────────────────
console.log('[4] 조회 동등성 (전셀)');
{
  const oiRow = (await queryOrderInfos(pool, { BizUnit: BIZ, SpecSeq: SPEC })).rows
    .find((o) => String(o.OrderInfoSeq) === String(OI)) || {};
  const direct = await queryPartBook(pool, { BizUnit: BIZ, OrderInfoSeq: OI, ModelSeq: oiRow.ModelSeq, SerialNo: oiRow.SerialNo });
  const web = await get(`/partbook?BizUnit=${BIZ}&OrderInfoSeq=${OI}&ModelSeq=${oiRow.ModelSeq ?? 0}&SerialNo=${encodeURIComponent(oiRow.SerialNo ?? '')}`);
  check('웹 응답 ok', web.ok === true, JSON.stringify(web).slice(0, 80));
  check('행수 일치', direct.rows.length === web.data.rows.length, `${direct.rows.length} vs ${web.data.rows.length}`);
  let cells = 0, diff = 0;
  for (let i = 0; i < Math.min(direct.rows.length, web.data.rows.length); i++) {
    for (const k of Object.keys(direct.rows[i])) {
      cells++;
      const x = direct.rows[i][k], y = web.data.rows[i][k];
      const xs = x instanceof Date ? x.toISOString() : x;
      if (JSON.stringify(xs) !== JSON.stringify(y)) diff++;
    }
  }
  console.log(`  (대조 셀 ${cells.toLocaleString()} / 불일치 ${diff})`);
  check('전셀 일치', diff === 0, String(diff));
  check('출력 컬럼 14개가 그리드 정의와 일치',
    JSON.stringify(web.meta.columns) === JSON.stringify(PARTBOOK_COLUMNS.map((c) => c.field)),
    String(web.meta.columns?.length));
}
console.log('');

// ── 5. ★Sub 드릴 — @ItemNo 가 상위품번에 매칭된다 ────────────────────────────
console.log('[5] 하위 구성품 드릴 (@ItemNo → PARENT_PART_NO)');
{
  let hit = null;
  for (const r of pbRows.slice(0, 40)) {
    const s = await queryPartBookSub(pool, { BizUnit: BIZ, ItemNo: r.ItemNo, FigNo: r.FigNo });
    if (s.rows.length) { hit = { r, s }; break; }
  }
  check('★하위 구성품이 실제로 반환되는 표본이 있다 (0건 통과 봉쇄)', !!hit,
    hit ? '' : '40행을 훑어도 Sub 0건 — 계약이 틀렸을 수 있다');
  if (hit) {
    console.log(`  (ItemNo=${hit.r.ItemNo} FigNo=${hit.r.FigNo} → ${hit.s.rows.length}행)`);
    check('★반환행의 PARENT_PART_NO 가 입력 ItemNo 와 같다 (매칭 대상 확증)',
      hit.s.rows.every((x) => String(x.PARENT_PART_NO ?? '').trim() === String(hit.r.ItemNo).trim()),
      String(hit.s.rows[0]?.PARENT_PART_NO));
    const web = await get(`/sub?BizUnit=${BIZ}&ItemNo=${encodeURIComponent(hit.r.ItemNo)}&FigNo=${encodeURIComponent(hit.r.FigNo)}`);
    check('sub 웹 응답 행수 일치', web.ok && web.data.rows.length === hit.s.rows.length,
      `${web.data?.rows?.length} vs ${hit.s.rows.length}`);
    check('sub 컬럼 10개가 그리드 정의와 일치',
      JSON.stringify(web.meta.columns) === JSON.stringify(PARTBOOK_SUB_COLUMNS.map((c) => c.field)));
  }
}
console.log('');

// ── 6. 첨부파일 ───────────────────────────────────────────────────────────────
console.log('[6] 첨부파일 (m3b)');
{
  const f = await queryFiles(pool, { BizUnit: BIZ, OrderInfoSeq: OI, SpecSeq: SPEC });
  console.log(`  (${f.rows.length}건)`);
  const web = await get(`/files?BizUnit=${BIZ}&OrderInfoSeq=${OI}&SpecSeq=${SPEC}`);
  check('첨부파일 조회 성공', web.ok === true, JSON.stringify(web).slice(0, 70));
  check('직접 vs 웹 건수 일치', f.rows.length === web.data.rows.length, `${f.rows.length} vs ${web.data.rows.length}`);
}
console.log('');

// ── 7. 정렬 결정성 · 성능 ─────────────────────────────────────────────────────
console.log('[7] 정렬 결정성 · 성능');
{
  const oiRow = { ModelSeq: 0, SerialNo: '' };
  const t0 = Date.now();
  const a = await queryPartBook(pool, { BizUnit: BIZ, OrderInfoSeq: OI, ...oiRow });
  const ms = Date.now() - t0;
  const b = await queryPartBook(pool, { BizUnit: BIZ, OrderInfoSeq: OI, ...oiRow });
  const k = (r) => r.rows.map((x) => `${x.FigNo}|${x.ItemNo}`).join('\n');
  console.log(`  (${a.rows.length}행 / ${ms}ms)`);
  check('2회 실행 행 순서 동일', k(a) === k(b));
  check('타임아웃 미만', ms < 60_000, `${ms}ms`);
  check('행 상한 규약', a.cap <= ROW_CAP, `cap=${a.cap}`);
}
console.log('');

// ── 8. READ-ONLY canary ───────────────────────────────────────────────────────
console.log('[8] READ-ONLY canary');
{
  const TABLES = ['evdm_TPDSpecBomPartBook', 'EVDM_TPDSpecBomPartBook_File', 'Evdm_TPDSpecOrderInfo'];
  const countOf = async (t) => {
    try { return (await pool.request().query(`SELECT COUNT(*) AS n FROM dbo.${t} WITH(NOLOCK)`)).recordset[0].n; }
    catch { return null; }
  };
  const before = {};
  for (const t of TABLES) before[t] = await countOf(t);
  await queryPartBook(pool, { BizUnit: BIZ, OrderInfoSeq: OI });
  await queryFiles(pool, { BizUnit: BIZ, OrderInfoSeq: OI, SpecSeq: SPEC });
  if (pbRows[0]) await queryPartBookSub(pool, { BizUnit: BIZ, ItemNo: pbRows[0].ItemNo, FigNo: pbRows[0].FigNo });
  let measured = 0;
  for (const t of TABLES) {
    const after = await countOf(t);
    if (before[t] === null || after === null) { check(`${t} 카나리 측정 가능`, false, '조회 불가'); continue; }
    measured++;
    check(`${t} delta 0 (${before[t].toLocaleString()}행)`, before[t] === after, `${before[t]} -> ${after}`);
  }
  check('카나리 측정 테이블 >= 2', measured >= 2, `${measured}종`);
}
console.log('');

console.log('='.repeat(70));
console.log(`PASS ${pass} / FAIL ${fails.length}`);
if (fails.length) for (const f of fails) console.log('  FAIL ' + f);
else console.log('전건 PASS');
process.exit(fails.length ? 1 : 0);
