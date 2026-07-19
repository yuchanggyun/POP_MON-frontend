// 화면(pgmSeq) → 연결 SP 체인 + Lua(인라인) 조회. 조회전용.
// 검증된 KWF 체인만 사용: _TCAPgmMethodItem(138005) → _TCAServiceMethodKWF → _TCAServiceMethodScript → _TCASQLScripts
// (docs/erp-mainprocess-deep/INDEX.md §2.1 · CLAUDE.md). core/*.py의 죽은 체인 사용 금지.
import { getPool, sql } from '../db.mjs';

const CHAIN_SQL = `
  SELECT mi.PgmMethodSeq, mi.ExecuteSeq, mi.TargetControlName, k.OrderSeq, q.SqlScriptID
  FROM EVDMCommon.dbo._TCAPgmMethodItem mi
  JOIN EVDMCommon.dbo._TCAServiceMethodKWF k
    ON k.CompanySeq = mi.CompanySeq AND k.ServiceSeq = mi.ServiceSeq
   AND k.MethodSeq = mi.MethodSeq AND ISNULL(k.NotUse, 0) = 0
  JOIN EVDMCommon.dbo._TCAServiceMethodScript s
    ON s.CompanySeq = k.CompanySeq AND s.ServiceSeq = k.ProcessServiceSeq
   AND s.MethodSeq = k.ProcessMethodSeq AND s.SqlScriptSeq > 0
  JOIN EVDMCommon.dbo._TCASQLScripts q
    ON q.CompanySeq = s.CompanySeq AND q.SqlScriptSeq = s.SqlScriptSeq
  WHERE mi.PgmSeq = @pgmSeq AND mi.PgmMethodType = 138005
  ORDER BY mi.PgmMethodSeq, mi.ExecuteSeq, k.OrderSeq, s.SortSeq`;

const LUA_SQL = `
  SELECT mi.PgmMethodSeq, mi.ExecuteSeq, mi.TargetControlName, mi.PgmMethodScript AS lua
  FROM EVDMCommon.dbo._TCAPgmMethodItem mi
  WHERE mi.PgmSeq = @pgmSeq AND mi.PgmMethodType = 138007
    AND LEN(ISNULL(mi.PgmMethodScript, '')) > 0
  ORDER BY mi.PgmMethodSeq, mi.ExecuteSeq`;

export function normalizeChainRows(rows) {
  const groups = [];
  const idx = new Map();
  for (const r of rows) {
    const key = `${r.PgmMethodSeq}:${r.ExecuteSeq}`;
    let g = idx.get(key);
    if (!g) {
      g = { pgmMethodSeq: r.PgmMethodSeq, executeSeq: r.ExecuteSeq, target: r.TargetControlName || '', steps: [] };
      idx.set(key, g);
      groups.push(g);
    }
    g.steps.push({ orderSeq: r.OrderSeq, sp: r.SqlScriptID });
  }
  return groups;
}

export async function getScreenSql(pgmSeq) {
  const pool = await getPool();
  const chain = await pool.request().input('pgmSeq', sql.Int, pgmSeq).query(CHAIN_SQL);
  const luaRs = await pool.request().input('pgmSeq', sql.Int, pgmSeq).query(LUA_SQL);
  return {
    sps: normalizeChainRows(chain.recordset),
    lua: luaRs.recordset.map((r) => ({
      pgmMethodSeq: r.PgmMethodSeq, executeSeq: r.ExecuteSeq, target: r.TargetControlName || '', lua: r.lua,
    })),
  };
}
