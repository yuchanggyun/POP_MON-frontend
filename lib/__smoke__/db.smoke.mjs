// db 스모크: .206 접속 + @@SERVERNAME/compat 확인. READ-ONLY.
// 실행: cd frontend && node lib/__smoke__/db.smoke.mjs
import { getPool } from '../db.mjs';

async function main() {
  const pool = await getPool();
  const r = await pool.request().query(
    "SELECT @@SERVERNAME AS serverName, DB_NAME() AS dbName, " +
    "(SELECT compatibility_level FROM sys.databases WHERE name = DB_NAME()) AS compat"
  );
  const row = r.recordset[0];
  console.log('serverName =', row.serverName);
  console.log('dbName     =', row.dbName);
  console.log('compat     =', row.compat);

  const ok = row.serverName === 'ERP-DB-MAIN';
  if (!ok) {
    console.error('[FAIL] expected @@SERVERNAME = ERP-DB-MAIN, got', row.serverName);
    process.exit(1);
  }
  console.log('[PASS] db smoke — @@SERVERNAME = ERP-DB-MAIN');
  process.exit(0);
}

main().catch((e) => {
  console.error('[FAIL] db smoke error:', e && e.message ? e.message : e);
  process.exit(1);
});
