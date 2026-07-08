// node scripts/run-sql.js sql/파일.sql — GO 단위 분할 실행 (대상: .env의 MSSQL_*)
require('dotenv').config();
const fs = require('fs');
const sql = require('mssql');

async function main() {
  const file = process.argv[2];
  if (!file) { console.error('usage: node scripts/run-sql.js <path.sql>'); process.exit(1); }
  const text = fs.readFileSync(file, 'utf-8');
  const batches = text.split(/^\s*GO\s*$/m).map((b) => b.trim()).filter(Boolean);
  const pool = await sql.connect({
    server: process.env.MSSQL_HOST, port: +process.env.MSSQL_PORT,
    database: process.env.MSSQL_DB, user: process.env.MSSQL_USER,
    password: process.env.MSSQL_PASSWORD,
    options: { encrypt: false, trustServerCertificate: true },
  });
  try {
    for (let i = 0; i < batches.length; i++) {
      await pool.request().batch(batches[i]);
      console.log(`[OK] batch ${i + 1}/${batches.length}`);
    }
  } finally { await pool.close(); }
}
main().catch((e) => { console.error('[FAIL]', e.message); process.exit(1); });
