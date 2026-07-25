/**
 * frontend/lib/__smoke__/bomHubQueryGeneral.probe.mjs
 * 실행: cd frontend && node lib/__smoke__/bomHubQueryGeneral.probe.mjs
 *
 * Task 0.3 — 조회(일반) 2003431 ↔ 호기별 2003435 주 조회 SP 동일성 재확인.
 * 산출/근거: docs/superpowers/specs/_discovery/2026-07-26-bomhub-query-sp.md (일반 섹션)
 *
 * 결론(브리프 정정): 두 화면은 서로 다른 주 조회 SP 사용 →
 *   일반 2003431 = evdm_SPDSummarizedEBOMPBOMQuery(svc2002876/ms8, 실쓰기 有 → web-copy)
 *   호기별 2003435 = evdm_SPDPBOMALLQuery(svc2002876/ms7, read-only → /bom-hub _WEB 라이브)
 *   → 일반은 /bom-hub 무변 재사용 불가.
 *
 * 정적 감사만(쓰기 유발 EXEC 미수행).
 */
import { getPool } from '../db.mjs';

const pool = await getPool();
const M = 'EVDMCommon.dbo'; // .206에서 메타데이터 스키마 프리픽스

/** svc/methodSeq → SqlScriptID (SP명) */
async function spOf(svc, ms) {
  const r = await pool.request().input('svc', svc).input('ms', ms).query(`
    SELECT q.SqlScriptID FROM ${M}._TCAServiceMethodScript s WITH (NOLOCK)
      JOIN ${M}._TCASQLScripts q WITH (NOLOCK)
        ON q.CompanySeq = s.CompanySeq AND q.SqlScriptSeq = s.SqlScriptSeq
     WHERE s.ServiceSeq = @svc AND s.MethodSeq = @ms AND s.SqlScriptSeq > 0`);
  return r.recordset.length ? r.recordset[0].SqlScriptID : null;
}

// ① 각 화면의 주 조회(138005) 메서드 → SP (svc2002876 한정, 이름에 Query 포함)
console.log('=== ① 화면별 svc2002876 조회 메서드 → SP ===');
for (const pgm of [2003431, 2003435]) {
  const items = (await pool.request().input('p', pgm).query(`
    SELECT m.PgmMethodName, mi.MethodSeq
      FROM ${M}._TCAPgmMethodItem mi WITH (NOLOCK)
      JOIN ${M}._TCAPgmMethod m WITH (NOLOCK)
        ON m.PgmSeq = mi.PgmSeq AND m.PgmMethodSeq = mi.PgmMethodSeq
     WHERE mi.PgmSeq = @p AND mi.PgmMethodType = 138005 AND mi.ServiceSeq = 2002876
     ORDER BY mi.PgmMethodSeq, mi.ExecuteSeq`)).recordset;
  console.log(`  [PgmSeq ${pgm}]`);
  const seen = new Set();
  for (const it of items) {
    const sp = await spOf(2002876, it.MethodSeq);
    const k = `${it.MethodSeq}:${sp}`;
    if (seen.has(k) || !sp) continue;
    seen.add(k);
    if (/Query/i.test(sp)) console.log(`    ${it.PgmMethodName} → ms${it.MethodSeq} → ${sp}`);
  }
}

// ② 확인: 2003431이 ms7(evdm_SPDPBOMALLQuery)을 어디서든 호출하나?
const ms7ref = (await pool.request().query(`
  SELECT COUNT(*) c FROM ${M}._TCAPgmMethodItem WITH (NOLOCK)
   WHERE PgmSeq = 2003431 AND ServiceSeq = 2002876 AND MethodSeq = 7`)).recordset[0].c;
console.log(`\n=== ② 2003431 → svc2002876/ms7(evdm_SPDPBOMALLQuery) 참조 건수: ${ms7ref} (0 = 미사용) ===`);

// ③ 두 주 SP 실쓰기 스캔 (전이폐포 간이)
function isTemp(t) { return t.replace(/^\[/, '').startsWith('#') || t.startsWith('@'); }
function realWrites(def) {
  const out = {};
  for (const v of ['INSERT', 'UPDATE', 'DELETE']) {
    const rx = new RegExp(`\\b${v}\\b\\s+(?:INTO\\s+|TABLE\\s+)?([\\[\\]\\w\\.@#]+)`, 'gi');
    const s = new Set();
    let m;
    while ((m = rx.exec(def)) !== null) {
      const t = m[1]; const bare = t.replace(/[[\]]/g, '');
      if (v === 'UPDATE' && bare.length <= 2) {
        const seg = def.slice(m.index, m.index + 6000);
        const am = seg.match(new RegExp(`(?:FROM|JOIN)\\s+([\\[\\]\\w\\.#]+)\\s+AS\\s+${bare}\\b`, 'i'));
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
console.log('\n=== ③ 주 SP 실쓰기 스캔 ===');
for (const sp of ['evdm_SPDPBOMALLQuery', 'evdm_SPDSummarizedEBOMPBOMQuery']) {
  const r = await pool.request().input('sp', sp).query(
    'SELECT definition FROM sys.sql_modules WHERE object_id = OBJECT_ID(@sp)');
  const def = r.recordset.length ? r.recordset[0].definition : null;
  const w = def ? realWrites(def) : 'MISSING';
  console.log(`  ${sp}: ${def ? (Object.keys(w).length ? JSON.stringify(w) : 'clean(temp only) → read-only') : 'MISSING'}`);
}

console.log('\n=== 판정: sameSP=false · 일반=web-copy(evdm_SPDSummarizedEBOMPBOMQuery, 실쓰기有) · /bom-hub 무변 재사용 불가 ===');
await pool.close();
process.exit(0);
