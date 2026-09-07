// [진단2] 가설: SP가 에러를 내부에서 삼키고 RETURN 하면 드라이버가 성공 처리 → commit 도달 → 잔재.
// K-System SP 관용구 `IF @@ERROR <> 0 RETURN` 이 정확히 그 구조다(evdm_SPDTDYexamRegListSave L102).
// **개발 DB(.71) 전용.**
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
console.log('접속:', await one('SELECT @@SERVERNAME s, DB_NAME() d'));

await pool.request().query(`
  IF OBJECT_ID('dbo.zz_diag2','U') IS NOT NULL DROP TABLE dbo.zz_diag2;
  CREATE TABLE dbo.zz_diag2 (n INT);
  IF OBJECT_ID('dbo.zz_diag2_sp','P') IS NOT NULL DROP PROCEDURE dbo.zz_diag2_sp;`);

// K-System 관용구 재현: INSERT 성공 → 실패문 → @@ERROR 확인 후 RETURN (에러를 삼킨다)
await pool.request().query(`
  CREATE PROCEDURE dbo.zz_diag2_sp AS
  BEGIN
    INSERT INTO dbo.zz_diag2(n) VALUES (1);
    BEGIN TRY
      INSERT INTO dbo.zz_no_such_xyz(n) VALUES(2);
    END TRY
    BEGIN CATCH
      -- 에러를 삼키고 정상 종료 (K-System 의 IF @@ERROR<>0 RETURN 과 같은 효과)
      RETURN
    END CATCH
  END`);

await pool.request().query('DELETE FROM dbo.zz_diag2');
const tx = new sql.Transaction(pool);
let threw = null, committed = false;
await tx.begin();
try {
  await new sql.Request(tx).execute('zz_diag2_sp');   // 에러가 드라이버까지 오는가?
  await tx.commit();                                  // 오지 않으면 여기 도달
  committed = true;
} catch (e) {
  threw = e.message.slice(0, 70);
  try { await tx.rollback(); } catch { /* 현행과 동일하게 삼킴 */ }
}
const left = (await one('SELECT COUNT(*) n FROM dbo.zz_diag2')).n;
console.log(`\n[SP가 에러를 삼키고 RETURN]`);
console.log(`   드라이버 예외: ${threw ?? '(없음 — 성공으로 처리)'}`);
console.log(`   commit 도달  : ${committed}`);
console.log(`   ★남은 행수   : ${left}  ${left > 0 ? '★잔재 — 가설 성립' : '(롤백/미삽입)'}`);

await pool.request().query(`DROP PROCEDURE dbo.zz_diag2_sp; DROP TABLE dbo.zz_diag2;`);
console.log('\n정리 완료');
await pool.close();
