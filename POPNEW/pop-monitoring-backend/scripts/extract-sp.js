// node scripts/extract-sp.js <SP명> <출력경로> — .206 sys.sql_modules에서 정의 추출
require('dotenv').config();
const fs = require('fs');
const sql = require('mssql');
async function main() {
  const [name, out] = process.argv.slice(2);
  const pool = await sql.connect({
    server: process.env.MSSQL_HOST, port: +process.env.MSSQL_PORT,
    database: process.env.MSSQL_DB, user: process.env.MSSQL_USER,
    password: process.env.MSSQL_PASSWORD,
    options: { encrypt: false, trustServerCertificate: true },
  });
  const r = await pool.request().input('n', sql.NVarChar, name)
    .query('SELECT m.definition FROM sys.sql_modules m WHERE m.object_id = OBJECT_ID(@n)');
  await pool.close();
  if (!r.recordset.length) throw new Error(`not found: ${name}`);
  fs.writeFileSync(out, r.recordset[0].definition, 'utf-8');
  console.log(`[OK] ${name} -> ${out} (${r.recordset[0].definition.length} chars)`);
}
main().catch((e) => { console.error('[FAIL]', e.message); process.exit(1); });
