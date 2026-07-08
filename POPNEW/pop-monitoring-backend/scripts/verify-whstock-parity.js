// 원본(XML) vs _WEB(평문) 동등성: RS1~3 전행·전컬럼 deep-equal (RS2는 WEB 추가 2컬럼 제외)
require('dotenv').config();
const sql = require('mssql');

const CASES = [
  { name: 'ATT 전체(스크린샷 기간)', f: { BizUnit: 5, DateFr: '20110101', DateTo: '20260703', QryType: 'S' } },
  { name: 'ATT + 품번 AX000-2466A-1', f: { BizUnit: 5, DateFr: '20110101', DateTo: '20260703', QryType: 'S', ItemNo: 'AX000-2466A-1' } },
  { name: '특장 2025 자산재고', f: { BizUnit: 2, DateFr: '20250101', DateTo: '20251231', QryType: 'B' } },
  { name: 'ATT 일반창고 단위별조회', f: { BizUnit: 5, DateFr: '20240101', DateTo: '20260703', QryType: 'S', SMWHKind: 8002001, IsUnitQry: '1' } },
  { name: 'CPT 2024 상반기', f: { BizUnit: 1, DateFr: '20240101', DateTo: '20240630', QryType: 'S' } },
];

const XML_FIELDS = ['BizUnit','FactUnit','DateFr','DateTo','WHSeq','FunctionWHSeq','SMWHKind','AssetSeq','ItemName','ItemNo','Spec','ItemSeq','CustSeq','ConvUnitSeq','IsUnitQry','IsSubDisplay','QryType','IsSetItem','IsTrustCust','WHCustSeq','MngDeptSeq','ItemClassLSeq','ItemClassMSeq','ItemClassSSeq'];
const INT_FIELDS = new Set(['BizUnit','FactUnit','WHSeq','FunctionWHSeq','SMWHKind','AssetSeq','ItemSeq','CustSeq','ConvUnitSeq','WHCustSeq','MngDeptSeq','ItemClassLSeq','ItemClassMSeq','ItemClassSSeq']);
const WEB_EXTRA = new Set(['CategorySeq', 'CategoryCode']);

function esc(v) { return String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function envelope(f) {
  const inner = XML_FIELDS.map((k) => `<${k}>${esc(f[k] ?? (INT_FIELDS.has(k) ? 0 : ''))}</${k}>`).join('');
  return `<ROOT><DataBlock1>${inner}</DataBlock1></ROOT>`;
}
function norm(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Math.round(v * 100000) / 100000;
  if (typeof v === 'string') return v.replace(/\s+$/,'');
  return v;
}
function rowKey(row, skip) {
  return JSON.stringify(Object.entries(row).filter(([k]) => !skip.has(k)).map(([,v]) => norm(v)));
}
// ordered=false → 행 순서 무관 멀티셋 비교(RS1/RS3: SP에 결정적 ORDER BY 없음)
// ordered=true  → 위치 기반 비교(RS2: 결정적 ORDER BY 존재, 기존 방식 유지)
function compareRs(a, b, skipB, label, ordered) {
  const errs = [];
  const la = a?.length ?? 0, lb = b?.length ?? 0;
  if (la !== lb) errs.push(`${label} 행수 ${la} vs ${lb}`);
  const keysA = (a ?? []).map((row) => rowKey(row, new Set()));
  const keysB = (b ?? []).map((row) => rowKey(row, skipB));
  if (!ordered) { keysA.sort(); keysB.sort(); }
  const n = Math.min(keysA.length, keysB.length);
  for (let i = 0; i < n; i++) {
    if (keysA[i] !== keysB[i]) {
      errs.push(`${label} row ${i} 불일치\n  원본: ${keysA[i]}\n  WEB : ${keysB[i]}`);
      if (errs.length > 5) break;
    }
  }
  return errs;
}
async function main() {
  const pool = await sql.connect({
    server: process.env.MSSQL_HOST, port: +process.env.MSSQL_PORT,
    database: process.env.MSSQL_DB, user: process.env.MSSQL_USER,
    password: process.env.MSSQL_PASSWORD,
    options: { encrypt: false, trustServerCertificate: true }, requestTimeout: 120000,
  });
  let fail = 0;
  for (const c of CASES) {
    // 원본 실행 (에러 포착)
    let orig = null, origErr = null;
    try {
      const r1 = pool.request();
      r1.input('xmlDocument', sql.NVarChar(sql.MAX), envelope(c.f));
      r1.input('xmlFlags', sql.Int, 2);
      r1.input('ServiceSeq', sql.Int, 3037); r1.input('WorkingTag', sql.NVarChar(10), 'Q');
      r1.input('CompanySeq', sql.Int, 1); r1.input('LanguageSeq', sql.Int, 1);
      r1.input('UserSeq', sql.Int, 0); r1.input('PgmSeq', sql.Int, 1491);
      orig = await r1.execute('_SLGWHStockListDynamicQuery');
    } catch (e) { origErr = e; }

    // 웹 실행 (에러 포착)
    let web = null, webErr = null;
    try {
      const r2 = pool.request();
      r2.input('CompanySeq', sql.Int, 1);
      for (const k of XML_FIELDS) {
        const v = c.f[k] ?? (INT_FIELDS.has(k) ? 0 : (k === 'QryType' ? 'S' : ''));
        if (INT_FIELDS.has(k)) r2.input(k, sql.Int, v);
        else if (['IsUnitQry','IsSubDisplay','QryType','IsSetItem','IsTrustCust'].includes(k)) r2.input(k, sql.NChar(1), v || (k === 'QryType' ? 'S' : ''));
        else if (['DateFr','DateTo'].includes(k)) r2.input(k, sql.NChar(8), v);
        else r2.input(k, sql.NVarChar, v);
      }
      r2.input('CategorySeq', sql.Int, 0);
      web = await r2.execute('EVDM_SLGWHStockListCategoryQuery_WEB');
    } catch (e) { webErr = e; }

    // 파리티 판정
    if (origErr && webErr) {
      // 둘 다 에러 → 메시지 정규화(앞뒤 공백 제거) 후 동일하면 PASS(파리티 일치)
      const mo = (origErr.message ?? '').trim();
      const mw = (webErr.message ?? '').trim();
      if (mo === mw) { console.log(`[PASS] ${c.name} (둘 다 동일 에러) ${mo}`); }
      else { fail++; console.log(`[FAIL] ${c.name} 에러 메시지 불일치\n  원본: ${mo}\n  WEB : ${mw}`); }
    } else if (origErr || webErr) {
      // 한쪽만 에러 → FAIL
      fail++;
      console.log(`[FAIL] ${c.name} 한쪽만 에러\n  원본: ${origErr ? (origErr.message ?? '').trim() : '(성공)'}\n  WEB : ${webErr ? (webErr.message ?? '').trim() : '(성공)'}`);
    } else {
      // 둘 다 성공 → RS1(멀티셋)/RS2(위치)/RS3(멀티셋) 비교
      const errs = [
        ...compareRs(orig.recordsets[0], web.recordsets[0], new Set(), 'RS1', false),
        ...compareRs(orig.recordsets[1], web.recordsets[1], WEB_EXTRA, 'RS2', true),
        ...compareRs(orig.recordsets[2], web.recordsets[2], new Set(), 'RS3', false),
      ];
      if (errs.length) { fail++; console.log(`[FAIL] ${c.name}\n` + errs.join('\n')); }
      else console.log(`[PASS] ${c.name} rows=${orig.recordsets.map((r) => r.length).join('/')}`);
    }
  }
  await pool.close();
  console.log(fail === 0 ? '=== PARITY 0불일치 ===' : `=== ${fail}/${CASES.length} 케이스 실패 ===`);
  process.exit(fail === 0 ? 0 : 1);
}
main().catch((e) => { console.error('[FAIL]', e.message); process.exit(1); });
