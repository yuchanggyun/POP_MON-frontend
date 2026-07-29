// READ-ONLY 회귀·동등성 게이트: 화면6 자재생산BOM 원가조회 (2003496).
// 실행: node lib/__smoke__/bomHubPbomCost.probe.mjs   (frontend/ 에서, 서버가 :3000 에 떠 있어야 함)
//
// 이 화면 고유 검증:
//   ① **OrderInfoSeq 필수** — SP WHERE 가 3키 등치라 빠지면 예외 없이 0행(조용한 무동작).
//      실제로 조사 중 ModelSeq/SerialNo 만 넣고 0행을 받아 한참 헤맸다. 계약으로 못박는다.
//   ② **쓰기 SP 가 화이트리스트에 없어야 한다** — 특히 `EVDM_SPDSpecOrderInfoItemQuery` 는
//      이름이 Query 인데 실테이블 DELETE+INSERT 다. 등재되면 그 순간 웹에 쓰기가 열린다.
//      웹 DB 계정이 sysadmin 이라 **DB 는 막아 주지 않는다** — 이 검사가 실질 방어다.
//   ③ 정렬 결정성 — 원본이 결정적이므로 웹은 재정렬하지 않는다. 그 전제를 매번 재확인한다.
import { getPool } from '../db.mjs';
import {
  querySpecs, queryOrderInfos, queryCost, summarize,
  buildCostFields, buildOrderInfoFields,
} from '../bomHubPbomCost.mjs';
import {
  COST_COLUMNS, ORDERINFO_COLUMNS, ORDERINFO_DEFAULTS, ROW_CAP, SORT_APPLIED_BY_APP, stockState,
} from '../bomHubPbomCostCodes.mjs';
import { SP_WHITELIST, assertWhitelisted } from '../ksXml.mjs';

const BASE = process.env.BASE || 'http://localhost:3000';
const API = '/api/bom-hub-pbom-cost';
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

// ── 1. SP 계약 + ★쓰기 SP 미등재 ──────────────────────────────────────────────
console.log('[1] SP 화이트리스트 계약 + 쓰기 SP 차단');
{
  check('evdm_SPDPBOMALLGroupPBOMQuery 엔트리 고정',
    JSON.stringify(SP_WHITELIST.evdm_SPDPBOMALLGroupPBOMQuery)
      === JSON.stringify({ serviceSeq: 2002876, block: 'DataBlock2', pgmSeq: 2003496 }),
    JSON.stringify(SP_WHITELIST.evdm_SPDPBOMALLGroupPBOMQuery));
  check('m1 은 기존 _WEB 사본 재사용', !!SP_WHITELIST.Evdm_SPDSpecMQuery_WEB);
  check('m2a 는 기존 _WEB 사본 재사용', !!SP_WHITELIST.EVDM_SPDSpecOrderInfoQuery_WEB);

  // ★ 이 화면 최대 위험 — 이름이 Query 인 쓰기 SP
  const FORBIDDEN = [
    'EVDM_SPDSpecOrderInfoItemQuery',   // Evdm_TPDSpecOrderInfoItem DELETE+INSERT
    'EVDM_SPDSpecOrderInfoSave',
    'evdm_SPDPBOMProcSave',
    'evdm_SPLMBOM_GroupStructure_PDBom_Save',
  ];
  for (const sp of FORBIDDEN) {
    check(`⛔ ${sp} 미등재`, !(sp in SP_WHITELIST), '화이트리스트에 있으면 웹에 쓰기가 열린다');
    let threw = false;
    try { assertWhitelisted(sp); } catch { threw = true; }
    check(`⛔ ${sp} 호출 시도가 거부된다`, threw);
  }
  // 재현하지 않기로 한 SP 도 등재되지 않았는지 (노출 최소화)
  for (const sp of ['EVDM_SPDSpecStructureQuery', 'evdm_SPDSummarizedEBOMALLQuery']) {
    check(`미사용 ${sp} 미등재 (노출 최소화)`, !(sp in SP_WHITELIST));
  }
}
console.log('');

// ── 2. 표본 결정적 선정 ───────────────────────────────────────────────────────
console.log('[2] 표본 선정 (업무키 기준, 결정적)');
const BIZ = 2;
const specs = await querySpecs(pool, { BizUnit: BIZ });
check('사양구조 목록 비어 있지 않다 (공허 통과 방지)', specs.rows.length > 0, `${specs.rows.length}건`);
// 수주가 실제로 있는 사양구조를 고른다 — 없는 것을 고르면 이후 절이 전부 공허해진다
let SPEC = null, ois = { rows: [] };
for (const s of [...specs.rows].sort((a, b) => a.SpecSeq - b.SpecSeq)) {
  const r = await queryOrderInfos(pool, { BizUnit: BIZ, SpecSeq: s.SpecSeq });
  if (r.rows.length) { SPEC = s.SpecSeq; ois = r; break; }
}
check('수주정보가 있는 사양구조를 찾았다', !!SPEC, String(SPEC));
console.log(`  BizUnit=${BIZ} SpecSeq=${SPEC} / 수주정보 ${ois.rows.length}건`);
const OI = ois.rows[0]?.OrderInfoSeq;
check('OrderInfoSeq 표본 확보', OI > 0, String(OI));
console.log('');

// ── 3. ★좁힘 3키 필수 (조용한 0행 방지) ──────────────────────────────────────
console.log('[3] 좁힘 강제 — 3키 중 하나라도 빠지면 400');
{
  for (const [q, why] of [
    [`?BizUnit=${BIZ}&SpecSeq=${SPEC}`, 'OrderInfoSeq 누락'],
    [`?BizUnit=${BIZ}&OrderInfoSeq=${OI}`, 'SpecSeq 누락'],
    [`?SpecSeq=${SPEC}&OrderInfoSeq=${OI}`, 'BizUnit 누락'],
    [`?BizUnit=${BIZ}&SpecSeq=${SPEC}&OrderInfoSeq=0`, 'OrderInfoSeq=0'],
  ]) {
    const r = await get(`/pbom${q}`);
    check(`${why} → BAD_PARAM`, r.ok === false && r.code === 'BAD_PARAM', JSON.stringify(r).slice(0, 80));
  }
  // ModelSeq/SerialNo 는 WHERE 에 없다 — 없어도 통과해야 한다
  const f = buildCostFields({ BizUnit: BIZ, SpecSeq: SPEC, OrderInfoSeq: OI });
  check('ModelSeq/SerialNo 없이도 봉투가 만들어진다', f.OrderInfoSeq === OI && f.ModelSeq === 0);
  check('봉투 5필드 고정', JSON.stringify(Object.keys(f)) === JSON.stringify(['BizUnit', 'SpecSeq', 'ModelSeq', 'SerialNo', 'OrderInfoSeq']), Object.keys(f).join(','));
  check('화이트리스트 밖 키는 봉투에서 제거된다',
    !('Evil' in buildCostFields({ BizUnit: BIZ, SpecSeq: SPEC, OrderInfoSeq: OI, Evil: 1 })));
  check('POST 는 405', (await (await fetch(`${BASE}${API}/specs?BizUnit=${BIZ}`, { method: 'POST' })).json()).code === 'METHOD');
}
console.log('');

// ── 4. 기본값 계약 ────────────────────────────────────────────────────────────
console.log('[4] 기본값 — 화면6 은 출하완료제외 위젯이 없어 기본이 전체(\'0\')다');
{
  const f = buildOrderInfoFields({ BizUnit: BIZ, SpecSeq: SPEC });
  check("InOutCheckYN 기본 '0'(전체)", f.InOutCheckYN === ORDERINFO_DEFAULTS.InOutCheckYN, String(f.InOutCheckYN));
  check('DVStatus 기본 0', f.DVStatus === 0);
  check("'1' 명시는 존중된다",
    buildOrderInfoFields({ BizUnit: BIZ, SpecSeq: SPEC, InOutCheckYN: '1' }).InOutCheckYN === '1');
}
console.log('');

// ── 5. ★조회 동등성 — 직접 SP vs 웹 API 전셀 ─────────────────────────────────
console.log('[5] 조회 동등성 (전셀)');
let direct = null;
{
  const t0 = Date.now();
  direct = await queryCost(pool, { BizUnit: BIZ, SpecSeq: SPEC, OrderInfoSeq: OI });
  const ms = Date.now() - t0;
  console.log(`  (직접 ${direct.rows.length}행 / ${ms}ms)`);
  check('직접 조회 결과가 비어 있지 않다 (공허 통과 방지)', direct.rows.length > 0, `${direct.rows.length}행`);

  const web = await get(`/pbom?BizUnit=${BIZ}&SpecSeq=${SPEC}&OrderInfoSeq=${OI}`);
  check('웹 응답 ok', web.ok === true, JSON.stringify(web).slice(0, 90));
  if (web.ok) {
    const a = direct.rows, b = web.data.rows;
    check('행수 일치', a.length === b.length, `직접 ${a.length} vs 웹 ${b.length}`);
    let cells = 0, diff = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      for (const k of Object.keys(a[i])) {
        cells++;
        const x = a[i][k], y = b[i][k];
        const xs = x instanceof Date ? x.toISOString() : x;
        if (JSON.stringify(xs) !== JSON.stringify(y)) diff++;
      }
    }
    console.log(`  (대조 셀 ${cells.toLocaleString()} / 불일치 ${diff})`);
    check('전셀 일치', diff === 0, String(diff));
    check('출력 컬럼 16개가 그리드 정의와 일치',
      JSON.stringify(web.meta.columns) === JSON.stringify(COST_COLUMNS.map((c) => c.field)),
      String(web.meta.columns?.length));
  }
}
console.log('');

// ── 6. 정렬 결정성 (재정렬 안 하는 전제) ──────────────────────────────────────
console.log('[6] 정렬 결정성 — 원본이 결정적이므로 웹은 재정렬하지 않는다');
{
  check('앱 정렬 부과 안 함이 명시돼 있다', SORT_APPLIED_BY_APP === false);
  const again = await queryCost(pool, { BizUnit: BIZ, SpecSeq: SPEC, OrderInfoSeq: OI });
  const k = (r) => r.rows.map((x) => `${x.ItemSeq}|${x.ItemNo}|${x.NeedQty1}`).join('\n');
  const same = k(direct) === k(again);
  check('2회 실행 행 순서 동일 (원본 결정적)', same,
    same ? '' : '원본이 비결정적이면 tie-breaker 를 부과해야 한다');
}
console.log('');

// ── 7. 성능·상한 ──────────────────────────────────────────────────────────────
console.log('[7] 성능 실측 · 행 상한');
{
  const t0 = Date.now();
  const r = await queryCost(pool, { BizUnit: BIZ, SpecSeq: SPEC, OrderInfoSeq: OI });
  const ms = Date.now() - t0;
  console.log(`  (${r.totalRowCount}행 / ${ms}ms / cap=${r.cap} / truncated=${r.truncated})`);
  check('타임아웃(90초) 미만', ms < 90_000, `${ms}ms`);
  check('행 상한 규약 노출', r.cap === ROW_CAP || r.cap <= ROW_CAP, `cap=${r.cap}`);
  const s = summarize(r.rows);
  check('요약 집계가 계산된다', s.itemCount === r.rows.length && Number.isFinite(s.purAmt));

  // 🔴 재고 부족 지표 — null 을 0 으로 세면 안 된다 (초판이 3.1배 부풀렸다: 923 vs 실제 293)
  const nullStk = r.rows.filter((x) => x.StkQty === null || x.StkQty === undefined).length;
  const naive = r.rows.filter((x) => Number(x.StkQty) < Number(x.NeedQty1)).length;
  const strict = r.rows.filter((x) => stockState(x) === 'short').length;
  console.log(`  (StkQty null ${nullStk}행 / 순진한 판정 ${naive} vs 규약 판정 ${strict})`);
  check('StkQty null 표본이 존재한다 (이 검사가 공허하지 않다)', nullStk > 0, `${nullStk}행`);
  check('★재고 부족이 null 을 0 으로 세지 않는다', s.shortage === strict && s.shortage < naive,
    `요약 ${s.shortage} / 규약 ${strict} / 순진 ${naive}`);
  check('재고 정보 없음 건수를 따로 보고한다', s.stockUnknown === nullStk, `${s.stockUnknown} vs ${nullStk}`);
  check('stockState 3상태 합이 전체와 같다',
    r.rows.filter((x) => stockState(x) === 'short').length
    + r.rows.filter((x) => stockState(x) === 'ok').length
    + r.rows.filter((x) => stockState(x) === 'unknown').length === r.rows.length);
}
console.log('');

// ── 8. READ-ONLY canary ───────────────────────────────────────────────────────
console.log('[8] READ-ONLY canary — 조회 전후 실테이블 delta 0');
{
  // ★ 이 화면의 쓰기 SP 가 건드리는 바로 그 테이블들을 감시한다.
  const TABLES = ['Evdm_TPDSpecOrderInfoItem', 'Evdm_TPDSpecOrderInfo',
    'evdm_TPDSpecBomOrderBuyReq', 'Evdm_TPDSpecD'];
  const countOf = async (t) => {
    try {
      const r = await pool.request().query(`SELECT COUNT(*) AS n FROM dbo.${t} WITH(NOLOCK)`);
      return r.recordset[0].n;
    } catch { return null; }
  };
  const before = {};
  for (const t of TABLES) before[t] = await countOf(t);
  await queryCost(pool, { BizUnit: BIZ, SpecSeq: SPEC, OrderInfoSeq: OI });
  await queryOrderInfos(pool, { BizUnit: BIZ, SpecSeq: SPEC });
  let measured = 0;
  for (const t of TABLES) {
    const after = await countOf(t);
    if (before[t] === null || after === null) { check(`${t} 카나리 측정 가능`, false, '조회 불가'); continue; }
    measured++;
    check(`${t} delta 0 (${before[t].toLocaleString()}행)`, before[t] === after, `${before[t]} -> ${after}`);
  }
  check('카나리 측정 테이블 >= 3', measured >= 3, `${measured}종`);
}
console.log('');

console.log('='.repeat(70));
console.log(`PASS ${pass} / FAIL ${fails.length}`);
if (fails.length) { for (const f of fails) console.log('  FAIL ' + f); }
else console.log('전건 PASS');
process.exit(fails.length ? 1 : 0);
