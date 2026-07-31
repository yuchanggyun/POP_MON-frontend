// READ-ONLY 회귀·동등성 게이트: 화면5 BOMHub-생산BOM추가 (2003503).
// 실행: node lib/__smoke__/bomHubPbomAdd.probe.mjs   (frontend/ 에서, 서버가 :3000 에 떠 있어야 함)
//
// 이 화면 고유 검증:
//   ① 🔴 **POStatus 빈값 함정** — 0 을 보내면 예외 없이 0행. SP 가 ISNULL(POStatus,0) 로 0 을
//      만드는데 분기는 2000279001/2000279002 뿐이라 0 은 어디에도 없다. lib 가 강제하는지 확인한다.
//   ② ★ **원본 vs `_WEB` 개조본 출력 동등성** — 사본이 순수 복사본이 아니라 성능 개조본이라
//      (인덱스 추가·조인 변경) 계약이 갈릴 수 있다. 상시 회귀로 유지한다.
//      ⚠ StkQty 는 라이브 재고라 실행 사이에 바뀔 수 있다 — 그건 계약 차이가 아니다(§2 참조).
//   ③ 쓰기 SP `evdm_SPDPBOMAddSave` 미등재.
import { getPool } from '../db.mjs';
import {
  querySpecs, queryOrderInfos, queryPbom, queryAddCandidates, summarize,
  buildPbomFields, buildAddFields, PBOM_SP_WEB, PBOM_SP_ORIGIN,
} from '../bomHubPbomAdd.mjs';
import { PBOM_COLUMNS, PO_STATUS, PBOM_DEFAULTS, ROW_CAP, SORT_APPLIED_BY_APP } from '../bomHubPbomAddCodes.mjs';
import { SP_WHITELIST, assertWhitelisted } from '../ksXml.mjs';

const BASE = process.env.BASE || 'http://localhost:3000';
const API = '/api/bom-hub-pbom-add';
let pass = 0;
const fails = [];
function check(label, cond, detail = '') {
  if (cond) { pass++; console.log(`  PASS  ${label}`); }
  else { fails.push(`${label}${detail ? ' — ' + detail : ''}`); console.log(`  FAIL  ${label}  ${detail}`); }
}
const get = async (p) => (await fetch(BASE + API + p)).json();

const pool = await getPool();
console.log('DB :', process.env.DB_HOST + ':' + process.env.DB_PORT, '/', process.env.DB_NAME, '/ user', process.env.DB_USER);
console.log('');

// ── 1. SP 계약 ────────────────────────────────────────────────────────────────
console.log('[1] SP 계약 + 쓰기 SP 차단');
{
  for (const sp of [PBOM_SP_WEB, PBOM_SP_ORIGIN, 'evdm_SPDPBOMAddQuery']) {
    check(`${sp} 등재`, !!SP_WHITELIST[sp], JSON.stringify(SP_WHITELIST[sp]));
  }
  check('원본 엔트리 고정',
    JSON.stringify(SP_WHITELIST[PBOM_SP_ORIGIN]) === JSON.stringify({ serviceSeq: 2002876, block: 'DataBlock2', pgmSeq: 2003503 }),
    JSON.stringify(SP_WHITELIST[PBOM_SP_ORIGIN]));
  check('⛔ evdm_SPDPBOMAddSave 미등재', !('evdm_SPDPBOMAddSave' in SP_WHITELIST));
  let threw = false;
  try { assertWhitelisted('evdm_SPDPBOMAddSave'); } catch { threw = true; }
  check('⛔ evdm_SPDPBOMAddSave 호출 거부', threw);
}
console.log('');

// ── 2. 🔴 POStatus 빈값 함정 ─────────────────────────────────────────────────
console.log('[2] POStatus 빈값 함정 — 0 을 보내면 예외 없이 0행이 된다');
{
  check('기본값이 선택안함(2000279001)', PBOM_DEFAULTS.POStatus === PO_STATUS.none, String(PBOM_DEFAULTS.POStatus));
  check('미지정 → 기본값 강제', buildPbomFields({ BizUnit: 2, SpecSeq: 1, OrderInfoSeq: 1 }).POStatus === PO_STATUS.none);
  check('0 을 명시해도 기본값으로 수렴 (SP 분기에 0 이 없다)',
    buildPbomFields({ BizUnit: 2, SpecSeq: 1, OrderInfoSeq: 1, POStatus: 0 }).POStatus === PO_STATUS.none);
  check('허용값은 존중', buildPbomFields({ BizUnit: 2, SpecSeq: 1, OrderInfoSeq: 1, POStatus: PO_STATUS.poReqPending }).POStatus === PO_STATUS.poReqPending);
  check('봉투 10필드 고정',
    JSON.stringify(Object.keys(buildPbomFields({ BizUnit: 2, SpecSeq: 1, OrderInfoSeq: 1 })))
      === JSON.stringify(['BizUnit', 'SpecSeq', 'ModelSeq', 'SerialNo', 'OrderInfoSeq', 'POYn', 'POStatus', 'IsStop', 'POchk', 'ProdPlanSeq']));
  check('화이트리스트 밖 키 제거', !('Evil' in buildPbomFields({ BizUnit: 2, SpecSeq: 1, OrderInfoSeq: 1, Evil: 1 })));
}
console.log('');

// ── 3. 표본 ───────────────────────────────────────────────────────────────────
console.log('[3] 표본 선정');
const BIZ = 2;
const specs = await querySpecs(pool, { BizUnit: BIZ });
check('사양구조 목록 비어 있지 않다', specs.rows.length > 0, `${specs.rows.length}건`);
let SPEC = null, OI = null, base = null;
outer:
for (const s of [...specs.rows].sort((a, b) => a.SpecSeq - b.SpecSeq)) {
  const ois = await queryOrderInfos(pool, { BizUnit: BIZ, SpecSeq: s.SpecSeq });
  for (const o of ois.rows.slice(0, 6)) {
    const r = await queryPbom(pool, { BizUnit: BIZ, SpecSeq: s.SpecSeq, OrderInfoSeq: o.OrderInfoSeq, ModelSeq: o.ModelSeq, SerialNo: o.SerialNo });
    if (r.rows.length) { SPEC = s.SpecSeq; OI = o.OrderInfoSeq; base = { ...o }; break outer; }
  }
}
check('★생산BOM 실데이터 표본을 찾았다 (공허 통과 방지)', !!SPEC, `SpecSeq=${SPEC} OI=${OI}`);
console.log(`  BizUnit=${BIZ} SpecSeq=${SPEC} OrderInfoSeq=${OI}`);
const IN = { BizUnit: BIZ, SpecSeq: SPEC, OrderInfoSeq: OI, ModelSeq: base?.ModelSeq, SerialNo: base?.SerialNo };
console.log('');

// ── 4. 가드 ───────────────────────────────────────────────────────────────────
console.log('[4] API 가드');
{
  for (const [q, why] of [
    [`?BizUnit=${BIZ}&SpecSeq=${SPEC}`, 'OrderInfoSeq 누락'],
    [`?BizUnit=${BIZ}&OrderInfoSeq=${OI}`, 'SpecSeq 누락'],
    [`?SpecSeq=${SPEC}&OrderInfoSeq=${OI}`, 'BizUnit 누락'],
  ]) {
    const r = await get(`/pbom${q}`);
    check(`${why} → BAD_PARAM`, r.ok === false && r.code === 'BAD_PARAM', JSON.stringify(r).slice(0, 70));
  }
  const a = await get(`/add-candidates?BizUnit=${BIZ}&SpecSeq=${SPEC}&OrderInfoSeq=${OI}`);
  check('add-candidates — BomOrderSeq 누락 → BAD_PARAM', a.ok === false && a.code === 'BAD_PARAM');
  check('POST 는 405', (await (await fetch(`${BASE}${API}/specs?BizUnit=${BIZ}`, { method: 'POST' })).json()).code === 'METHOD');
}
console.log('');

// ── 5. ★원본 vs 개조본 동등성 ────────────────────────────────────────────────
console.log('[5] ★원본 vs _WEB 개조본 출력 동등성');
let origin = null, web = null;
{
  const t0 = Date.now(); origin = await queryPbom(pool, IN, { sp: PBOM_SP_ORIGIN }); const msO = Date.now() - t0;
  const t1 = Date.now(); web = await queryPbom(pool, IN, { sp: PBOM_SP_WEB }); const msW = Date.now() - t1;
  console.log(`  (원본 ${origin.totalRowCount}행 ${msO}ms / 개조본 ${web.totalRowCount}행 ${msW}ms)`);
  check('원본 결과가 비어 있지 않다 (공허 통과 방지)', origin.rows.length > 0, `${origin.rows.length}행`);
  check('행수 동일', origin.totalRowCount === web.totalRowCount, `${origin.totalRowCount} vs ${web.totalRowCount}`);
  const ko = origin.rows.length ? Object.keys(origin.rows[0]) : [];
  const kw = web.rows.length ? Object.keys(web.rows[0]) : [];
  check('컬럼 목록·순서 동일', JSON.stringify(ko) === JSON.stringify(kw), `${ko.length} vs ${kw.length}`);

  const key = (x) => `${x.BomOrderSeq}|${x.BomOrderSerl}|${x.ItemNo}|${x.Chknum}`;
  const so = [...origin.rows].sort((a, b) => (key(a) < key(b) ? -1 : 1));
  const sw = [...web.rows].sort((a, b) => (key(a) < key(b) ? -1 : 1));
  let cells = 0, diff = 0; const byCol = {};
  for (let i = 0; i < Math.min(so.length, sw.length); i++) {
    for (const k of ko) {
      cells++;
      const x = so[i][k], y = sw[i][k];
      const xs = x instanceof Date ? x.toISOString() : x;
      const ys = y instanceof Date ? y.toISOString() : y;
      if (JSON.stringify(xs) !== JSON.stringify(ys)) { diff++; byCol[k] = (byCol[k] || 0) + 1; }
    }
  }
  console.log(`  (대조 셀 ${cells.toLocaleString()} / 불일치 ${diff}${diff ? ' ' + JSON.stringify(byCol) : ''})`);
  // ⚠ StkQty(현재고)는 라이브 값이라 두 호출 사이에 실제로 바뀔 수 있다.
  //   그건 계약 차이가 아니므로 "StkQty 외 불일치 0" 을 계약으로 삼고, StkQty 는 별도로 관대하게 본다.
  const nonStock = Object.entries(byCol).filter(([k]) => k !== 'StkQty').reduce((a, [, v]) => a + v, 0);
  check('★StkQty 외 전셀 일치 (계약 동일)', nonStock === 0, JSON.stringify(byCol));
  if (byCol.StkQty) console.log(`  (참고: StkQty ${byCol.StkQty}건 차이 — 라이브 재고 변동. 계약 차이 아님)`);
}
console.log('');

// ── 6. 웹 API 동등성 ─────────────────────────────────────────────────────────
console.log('[6] 웹 API 동등성');
{
  const qs = new URLSearchParams({ BizUnit: BIZ, SpecSeq: SPEC, OrderInfoSeq: OI, ModelSeq: IN.ModelSeq ?? 0, SerialNo: IN.SerialNo ?? '' });
  const r = await get(`/pbom?${qs}`);
  check('웹 응답 ok', r.ok === true, JSON.stringify(r).slice(0, 70));
  check('행수 일치 (웹 vs 직접)', r.data.rows.length === web.rows.length, `${r.data.rows.length} vs ${web.rows.length}`);
  check('출력 컬럼 63개가 그리드 정의와 일치',
    JSON.stringify(r.meta.columns) === JSON.stringify(PBOM_COLUMNS.map((c) => c.field)), String(r.meta.columns?.length));
  const s = summarize(r.data.rows);
  check('요약 집계 계산됨', s.itemCount === r.data.rows.length && Number.isFinite(s.purchase));
}
console.log('');

// ── 7. 정렬 결정성 · 성능 ────────────────────────────────────────────────────
console.log('[7] 정렬 결정성 · 성능');
{
  check('앱 정렬 부과 안 함이 명시돼 있다', SORT_APPLIED_BY_APP === false);
  const again = await queryPbom(pool, IN, { sp: PBOM_SP_WEB });
  const k = (r) => r.rows.map((x) => `${x.BomOrderSeq}|${x.BomOrderSerl}|${x.ItemNo}`).join('\n');
  check('2회 실행 행 순서 동일', k(web) === k(again));
  check('행 상한 규약', web.cap <= ROW_CAP, `cap=${web.cap}`);
}
console.log('');

// ── 8. m16 추가대상 드릴 ─────────────────────────────────────────────────────
console.log('[8] 추가대상 드릴 (m16)');
{
  const rowWithSeq = web.rows.find((r) => r.BomOrderSeq > 0);
  check('BomOrderSeq 를 가진 행이 있다', !!rowWithSeq);
  if (rowWithSeq) {
    const d = await queryAddCandidates(pool, { ...IN, BomOrderSeq: rowWithSeq.BomOrderSeq, BomOrderSerl: rowWithSeq.BomOrderSerl });
    console.log(`  (BomOrderSeq=${rowWithSeq.BomOrderSeq} → ${d.rows.length}행)`);
    const qs = new URLSearchParams({ ...IN, BomOrderSeq: rowWithSeq.BomOrderSeq, BomOrderSerl: rowWithSeq.BomOrderSerl ?? 0 });
    const r = await get(`/add-candidates?${qs}`);
    check('추가대상 조회 성공', r.ok === true, JSON.stringify(r).slice(0, 70));
    check('직접 vs 웹 행수 일치', d.rows.length === r.data.rows.length, `${d.rows.length} vs ${r.data.rows.length}`);
  }
}
console.log('');

// ── 9. READ-ONLY canary ──────────────────────────────────────────────────────
console.log('[9] READ-ONLY canary');
{
  const TABLES = ['evdm_TPDSpecBomOrderBuyReq', 'Evdm_TPDSpecOrderInfo', 'Evdm_TPDSpecD'];
  const countOf = async (t) => {
    try { return (await pool.request().query(`SELECT COUNT(*) AS n FROM dbo.${t} WITH(NOLOCK)`)).recordset[0].n; }
    catch { return null; }
  };
  const before = {};
  for (const t of TABLES) before[t] = await countOf(t);
  await queryPbom(pool, IN, { sp: PBOM_SP_WEB });
  await queryPbom(pool, IN, { sp: PBOM_SP_ORIGIN });
  let measured = 0;
  for (const t of TABLES) {
    const after = await countOf(t);
    if (before[t] === null || after === null) { check(`${t} 카나리 측정 가능`, false, '조회 불가'); continue; }
    measured++;
    check(`${t} delta 0 (${before[t].toLocaleString()}행)`, before[t] === after, `${before[t]} -> ${after}`);
  }
  check('카나리 측정 >= 2', measured >= 2, `${measured}종`);
}
console.log('');

console.log('='.repeat(70));
console.log(`PASS ${pass} / FAIL ${fails.length}`);
if (fails.length) for (const f of fails) console.log('  FAIL ' + f);
else console.log('전건 PASS');
process.exit(fails.length ? 1 : 0);
