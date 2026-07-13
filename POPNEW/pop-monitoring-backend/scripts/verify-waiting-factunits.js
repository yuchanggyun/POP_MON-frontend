// node scripts/verify-waiting-factunits.js — Phase 0 실측 (읽기 전용)
// FactUnit 2(CP)/3(FE)/4(AT)에서 AT 파이프라인 SP 3종 + 활동 SELECT 동작 검증
require('dotenv').config();
const sql = require('mssql');

const FACT_UNITS = [2, 3, 4];
const SP_LOCATIONS = 'EVDM_SPDCodeHelpPOPWorkLocation';
const SP_PLANS = 'evdm_SPDNewPOPDailyMultiWorkerProdPlanQuery';
const SP_PROC_ROWS = 'evdm_SPDPOPDailyWorkProcQuery_AT';

const buildXml = (fields) =>
  `<ROOT><DataBlock1>` +
  `<WorkingTag>A</WorkingTag><IDX_NO>1</IDX_NO><Status>0</Status>` +
  `<DataSeq>1</DataSeq><Selected>1</Selected>` +
  `<TABLE_NAME>DataBlock1</TABLE_NAME><IsChangedMst>0</IsChangedMst>` +
  Object.entries(fields).map(([k, v]) => `<${k}>${v}</${k}>`).join('') +
  `</DataBlock1></ROOT>`;

const ymd = (d) =>
  `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

async function execStandard(pool, sp, fields) {
  const req = pool.request();
  req.input('xmlDocument', sql.NVarChar(sql.MAX), buildXml(fields));
  req.input('xmlFlags', sql.Int, 2);
  req.input('ServiceSeq', sql.Int, 0);
  req.input('WorkingTag', sql.NVarChar(50), '');
  req.input('CompanySeq', sql.Int, 1);
  req.input('LanguageSeq', sql.Int, 1);
  req.input('UserSeq', sql.Int, 0);
  req.input('PgmSeq', sql.Int, 0);
  const r = await req.execute(sp);
  return r.recordsets?.[0] ?? r.recordset ?? [];
}

async function execLocations(pool, factUnit) {
  const req = pool.request();
  req.input('WorkingTag', sql.NVarChar(1), 'A');
  req.input('LanguageSeq', sql.Int, 1);
  req.input('CodeHelpSeq', sql.Int, 0);
  req.input('DefQueryOption', sql.Int, 1);
  req.input('CodeHelpType', sql.TinyInt, 0);
  req.input('PageCount', sql.Int, 100);
  req.input('CompanySeq', sql.Int, 1);
  req.input('Keyword', sql.NVarChar(50), '');
  req.input('Param1', sql.NVarChar(50), String(factUnit));
  req.input('Param2', sql.NVarChar(50), '');
  req.input('Param3', sql.NVarChar(50), '');
  req.input('Param4', sql.NVarChar(50), '');
  const r = await req.execute(SP_LOCATIONS);
  return r.recordset ?? [];
}

async function main() {
  const pool = await sql.connect({
    server: process.env.MSSQL_HOST, port: +process.env.MSSQL_PORT,
    database: process.env.MSSQL_DB, user: process.env.MSSQL_USER,
    password: process.env.MSSQL_PASSWORD,
    options: { encrypt: false, trustServerCertificate: true },
  });
  const today = ymd(new Date());
  try {
    for (const factUnit of FACT_UNITS) {
      console.log(`\n===== FactUnit=${factUnit} =====`);
      // 1) 위치 목록 (부문 매핑 원천 — 이름 전수 출력)
      let locs;
      try {
        locs = await execLocations(pool, factUnit);
        console.log(`[locations] ${locs.length} rows`);
        for (const l of locs) console.log(`  ProcLocSeq=${l.ProcLocSeq} ProcLocName="${String(l.ProcLocName ?? '').trim()}"`);
      } catch (e) { console.log(`[locations] ERROR: ${e.message}`); continue; }
      if (locs.length === 0) { console.log('[locations] 0 rows — 이 FactUnit 판정: 위치 없음'); continue; }

      // 2) 첫 위치 플랜 스윕 (20250101~금일)
      let plans = [];
      try {
        plans = await execStandard(pool, SP_PLANS, {
          FactUnit: factUnit, ProcLocSeq: Number(locs[0].ProcLocSeq),
          ModelSeq: 0, ItemSeq: 0, ProdPlanNo: '',
          StartDate: '20250101', EndDate: today,
        });
        console.log(`[plans(loc=${locs[0].ProcLocSeq})] ${plans.length} rows; sample=`,
          plans.slice(0, 3).map((p) => `${String(p.ProdPlanNo).trim()}/${String(p.WorkStatusName ?? '').trim()}`));
      } catch (e) { console.log(`[plans] ERROR: ${e.message}`); }

      // 3) 첫 플랜 공정 행 (컬럼 구조 + 상태 분포)
      if (plans.length > 0) {
        try {
          const p = plans[0];
          const procs = await execStandard(pool, SP_PROC_ROWS, {
            FactUnit: factUnit, ProcLocSeq: Number(p.ProcLocSeq),
            ProdPlanSeq: Number(p.ProdPlanSeq), ProcSeq: 0, ModelSeq: 0, SerialNo: '',
          });
          const dist = {};
          for (const r of procs) { const s = String(r.WorkStatusName ?? '').trim() || '(빈값)'; dist[s] = (dist[s] ?? 0) + 1; }
          console.log(`[procRows(plan=${p.ProdPlanSeq})] ${procs.length} rows; status dist=`, dist);
          if (procs.length > 0) console.log('  columns=', Object.keys(procs[0]).join(','));
        } catch (e) { console.log(`[procRows] ERROR: ${e.message}`); }
      }

      // 4) 플랜별 최종 작업활동일 규모
      try {
        const req = pool.request();
        req.input('FactUnit', sql.Int, factUnit);
        const r = await req.query(
          `SELECT COUNT(*) AS planCount FROM (
             SELECT ProdPlanSeq FROM EVDM_TPDPOPDailyWork
             WHERE CompanySeq = 1 AND FactUnit = @FactUnit GROUP BY ProdPlanSeq) t`);
        console.log(`[lastActivity] distinct plans=${r.recordset[0].planCount}`);
      } catch (e) { console.log(`[lastActivity] ERROR: ${e.message}`); }
    }
  } finally { await pool.close(); }
}
main().catch((e) => { console.error('[FAIL]', e.message); process.exit(1); });
