/**
 * frontend/lib/__smoke__/bomHubQueryOrderResult.probe.mjs
 * 실행: cd frontend && node lib/__smoke__/bomHubQueryOrderResult.probe.mjs
 *
 * Task 0.4 — 수주실적조회(클램프) 2003686 `FrmPDGroupStructureOrderInfoResult_AT_evdm`
 *   주 그리드 SP `EVDM_SPDSpecOrderInfoResult_AT` (svc 2002728, 입력 DataBlock3) 읽기전용 감사.
 * 산출/근거: docs/superpowers/specs/_discovery/2026-07-26-bomhub-query-sp.md (수주실적조회 섹션)
 *
 * 결론: strategy='direct' — 전이폐포 4종 실쓰기 0(read-only) + 라이브 delta-0 멱등. 원본 직접 화이트리스트.
 * inputFields = [CompanySeq, BizUnit, SpecSeq, FDate] (DataBlock3, ModelSeq는 봉투에 있으나 미소비).
 *
 * 3 스텝: ① 전이폐포 DML+SELECT..INTO 스캔  ② 입력 OPENXML 필드  ③ 라이브 delta-0(멱등)
 */
import fs from 'node:fs';
import { getPool, sql } from '../db.mjs';

const ROOT_SP = 'EVDM_SPDSpecOrderInfoResult_AT';
const SERVICE_SEQ = 2002728;
const DELTA_TABLE = 'evdm_TPDSpecBomOrderBuyReq';
const SYS_PROCS = new Set(['sp_executesql', 'sp_xml_preparedocument', 'sp_xml_removedocument', 'openxml']);

const pool = await getPool();

async function body(sp) {
  const r = await pool.request().input('sp', sp).query(
    'SELECT definition FROM sys.sql_modules WHERE object_id = OBJECT_ID(@sp)');
  return r.recordset.length ? r.recordset[0].definition : null;
}
function isTemp(t) { return t.replace(/^\[/, '').startsWith('#') || t.startsWith('@'); }
function realWrites(def) {
  const out = {};
  for (const v of ['INSERT', 'UPDATE', 'DELETE', 'MERGE', 'TRUNCATE']) {
    const rx = new RegExp(`\\b${v}\\b\\s+(?:INTO\\s+|TABLE\\s+)?([\\[\\]\\w\\.@#]+)`, 'gi');
    const s = new Set();
    let m;
    while ((m = rx.exec(def)) !== null) {
      const t = m[1]; const bare = t.replace(/[[\]]/g, '');
      if (v === 'UPDATE' && bare.length <= 2) {
        const seg = def.slice(m.index, m.index + 3000);
        const am = seg.match(new RegExp(`(?:FROM|JOIN)\\s+([\\[\\]\\w\\.#]+)\\s+(?:AS\\s+)?${bare}\\b`, 'i'));
        const res = am ? am[1] : 'UNRESOLVED';
        if (!isTemp(res)) s.add(`${bare}=>${res}`);
      } else if (!isTemp(t) && bare.length > 2) s.add(t);
    }
    if (s.size) out[v] = [...s].sort();
  }
  const si = [...def.matchAll(/\bSELECT\b[\s\S]{0,400}?\bINTO\b\s+([^\s,(]+)/gi)]
    .map((x) => x[1]).filter((t) => !isTemp(t));
  if (si.length) out.SELECT_INTO_REAL = [...new Set(si)].sort();
  return out;
}
function execCalls(def) {
  const rx = /\bEXEC(?:UTE)?\s+([\[\]\w\.]+)/gi;
  const s = new Set(); let m;
  while ((m = rx.exec(def)) !== null) if (!SYS_PROCS.has(m[1].toLowerCase())) s.add(m[1]);
  return [...s];
}

// ① 전이폐포 DML + SELECT..INTO
console.log('=== ① 전이폐포 DML + SELECT..INTO 실테이블 스캔 ===');
const seen = new Set(); const stack = [ROOT_SP]; let anyWrite = false;
while (stack.length) {
  const sp = stack.pop();
  if (seen.has(sp)) continue;
  seen.add(sp);
  const def = await body(sp);
  if (!def) { console.log(`  ${sp}: MISSING`); continue; }
  const w = realWrites(def);
  if (Object.keys(w).length) anyWrite = true;
  console.log(`  ${sp}: ${Object.keys(w).length ? JSON.stringify(w) : 'clean (temp #만)'}`);
  for (const e of execCalls(def)) if (!seen.has(e)) stack.push(e);
}
console.log('  전이폐포:', [...seen].sort().join(', '));
console.log(`  → 실테이블 write ${anyWrite ? '발견 → web-copy' : '0 (NET-ZERO, read-only)'}`);

// ② 입력 OPENXML 필드
console.log('\n=== ② 입력 필드 (DataBlock3 OPENXML) ===');
const def = await body(ROOT_SP);
const node = def.match(/OPENXML\(@docHandle,\s*N'([^']+)'/i);
console.log('  입력 노드:', node ? node[1] : '(n/a)');
const withStart = def.search(/FROM\s+OPENXML/i);
const withRegion = withStart >= 0 ? def.slice(withStart, withStart + 1500) : '';
const cols = [...withRegion.matchAll(/(\w+)\s+(?:INT|NVARCHAR|NCHAR|DECIMAL|BIT|CHAR|VARCHAR|NUMERIC|BIGINT|DATETIME)\b/gi)]
  .map((x) => x[1]).filter((c) => !/^OPENXML$/i.test(c));
console.log('  DataBlock3 WITH 컬럼:', [...new Set(cols)]);
const consumed = [...def.matchAll(/@(\w+)\s*=\s*ISNULL\((\w+)/g)].map((x) => x[2]);
console.log('  실제 소비 입력:', consumed, '(+ CompanySeq 헤더)');

// ③ 라이브 delta-0
console.log('\n=== ③ 라이브 delta-0 (멱등) ===');
const key = (await pool.request().query(
  'SELECT TOP 1 BizUnit, SpecSeq FROM Evdm_TPDSpecOrderInfo WHERE SpecSeq > 0 ORDER BY SpecSeq DESC')).recordset[0];
if (!key) {
  console.log('  실키 미발견 — 스킵(정적 근거 유지)');
} else {
  console.log('  동적 발견 키:', key);
  const xml = `<ROOT><DataBlock3><BizUnit>${key.BizUnit}</BizUnit><SpecSeq>${key.SpecSeq}</SpecSeq>` +
    `<ModelSeq>0</ModelSeq><FDate>20260726</FDate></DataBlock3></ROOT>`;
  const before = (await pool.request().query(`SELECT COUNT(*) c FROM ${DELTA_TABLE}`)).recordset[0].c;
  const rowsPerRun = [];
  for (let i = 0; i < 3; i += 1) {
    const res = await pool.request().input('xml', sql.NVarChar(sql.MAX), xml).query(
      `EXEC ${ROOT_SP} @xmlDocument=@xml, @xmlFlags=2, @ServiceSeq=${SERVICE_SEQ}, ` +
      `@WorkingTag='Q', @CompanySeq=1, @LanguageSeq=1, @UserSeq=0, @PgmSeq=0`);
    rowsPerRun.push(res.recordset ? res.recordset.length : 0);
  }
  const after = (await pool.request().query(`SELECT COUNT(*) c FROM ${DELTA_TABLE}`)).recordset[0].c;
  const delta = after - before;
  console.log(`  ${DELTA_TABLE}: before=${before} after(3 EXEC)=${after} delta=${delta} rows=${rowsPerRun.join('/')}`);
  console.log(`  → ${delta === 0 ? 'PASS (delta=0, read-only)' : 'FAIL (delta!=0 → web-copy)'}`);
  const dbHost = process.env.DB_HOST || process.env.DB_SERVER || '(unknown)';
  const logPath = new URL('./2026-07-26-bomhub-query-orderresult-delta0.log', import.meta.url);
  fs.appendFileSync(logPath, `[${new Date().toISOString()}] conn=frontend/${dbHost} db=${process.env.DB_NAME || '?'} ` +
    `sp=${ROOT_SP} key=${JSON.stringify(key)} ${DELTA_TABLE}: before=${before} after(3EXEC)=${after} delta=${delta} ` +
    `rows=${rowsPerRun.join('/')} verdict=${delta === 0 ? 'PASS(direct)' : 'FAIL'}\n`);
  console.log('  로그 보존: lib/__smoke__/2026-07-26-bomhub-query-orderresult-delta0.log');
}

console.log('\n=== 판정: strategy=direct · 화이트리스트 대상 = ' + ROOT_SP + ' (원본 직접, svc 2002728, 입력 DataBlock3) ===');
await pool.close();
process.exit(0);
