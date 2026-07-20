// SP 본문 조회. 조회전용. 연결 DB=EVDM 이므로 sys.* 는 EVDM 카탈로그.
// SP명은 반드시 파라미터화(@n)로만 대상 특정 — OBJECT_ID 문자열 결합 금지.
import { getPool, sql } from '../db.mjs';

export function isValidSpName(name) {
  return typeof name === 'string' && /^[A-Za-z0-9_]{1,128}$/.test(name);
}

export async function getSpSource(name) {
  if (!isValidSpName(name)) return null;
  const pool = await getPool();
  const rs = await pool.request()
    .input('n', sql.NVarChar, name)
    .query(`SELECT m.definition
              FROM sys.sql_modules m
              JOIN sys.procedures p ON p.object_id = m.object_id
             WHERE p.name = @n`);
  const r = rs.recordset[0];
  return r ? { name, definition: r.definition } : null;
}
