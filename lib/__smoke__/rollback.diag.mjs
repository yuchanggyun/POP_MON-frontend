// [진단] _runChain 롤백 미작동 원인 규명 — **개발 DB(.71)에서만** 실행한다.
// 운영(.206)에서 통제를 먼저 돌려 잔재를 남긴 사고의 후속(H10: 쓰기 통제는 .71 선행).
// 커밋 대상 아님(lib/__smoke__ 관행).
import sql from 'mssql';
import { readFileSync } from 'node:fs';

const env = {};
for (const raw of readFileSync('.env.dev71.local', 'utf8').split('\n')) {
  const l = raw.trim();
  if (!l || l.startsWith('#') || !l.includes('=')) continue;
  const i = l.indexOf('=');
  env[l.slice(0, i).trim()] = l.slice(i + 1).split('#')[0].trim();
}
if (env.DB_HOST.includes('100.206')) { console.error('운영 DB — 중단'); process.exit(1); }

const pool = await new sql.ConnectionPool({
  server: env.DB_HOST, port: Number(env.DB_PORT), user: env.DB_USER, password: env.DB_PW,
  database: env.DB_NAME, options: { encrypt: false, trustServerCertificate: true },
}).connect();

const one = async (q) => (await pool.request().query(q)).recordset[0];
console.log('접속:', await one('SELECT @@SERVERNAME s, DB_NAME() d, SUSER_SNAME() u'));

// 진단용 임시 테이블 — 실 업무 테이블을 건드리지 않는다
await pool.request().query(`
  IF OBJECT_ID('dbo.zz_rollback_diag','U') IS NOT NULL DROP TABLE dbo.zz_rollback_diag;
  CREATE TABLE dbo.zz_rollback_diag (n INT);
  IF OBJECT_ID('dbo.zz_rollback_diag_sp','P') IS NOT NULL DROP PROCEDURE dbo.zz_rollback_diag_sp;`);
await pool.request().query(`
  CREATE PROCEDURE dbo.zz_rollback_diag_sp AS
  BEGIN
    INSERT INTO dbo.zz_rollback_diag(n) VALUES (1);   -- 성공
    INSERT INTO dbo.zz_no_such_table_xyz(n) VALUES(2); -- 실패(객체 없음)
  END`);

async function scenario(label, xactAbort) {
  await pool.request().query('DELETE FROM dbo.zz_rollback_diag');
  const tx = new sql.Transaction(pool);
  let rollbackErr = null, execErr = null;
  await tx.begin();
  try {
    if (xactAbort) await new sql.Request(tx).query('SET XACT_ABORT ON');
    await new sql.Request(tx).execute('zz_rollback_diag_sp');
  } catch (e) {
    execErr = e.message.slice(0, 60);
    // ★현행 코드와 동일: 롤백 실패를 삼킨다
    try { await tx.rollback(); } catch (r) { rollbackErr = r.message.slice(0, 80); }
  }
  const left = (await one('SELECT COUNT(*) n FROM dbo.zz_rollback_diag')).n;
  console.log(`\n[${label}] XACT_ABORT=${xactAbort ? 'ON' : 'OFF(기본)'}`);
  console.log(`   EXEC 에러   : ${execErr ?? '(없음)'}`);
  console.log(`   ROLLBACK 에러: ${rollbackErr ?? '(없음 — 성공)'}`);
  console.log(`   ★남은 행수  : ${left}  ${left === 0 ? '(롤백됨)' : '(★잔재!)'}`);
}

await scenario('A. 현행 그대로', false);
await scenario('B. XACT_ABORT ON', true);

await pool.request().query(`
  DROP PROCEDURE dbo.zz_rollback_diag_sp;
  DROP TABLE dbo.zz_rollback_diag;`);
console.log('\n진단용 객체 정리 완료');
await pool.close();
