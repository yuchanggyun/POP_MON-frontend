// WMS DDL 적용기 — .env.dev71.local 로만 접속. 운영(.206) 차단 가드.
// 사용: node scripts/wms/apply-ddl-dev71.mjs ddl_m1.sql   (또는 ddl_m1_rollback.sql)
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import mssql from 'mssql';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const env = {};
for (const raw of readFileSync(resolve(root, '.env.dev71.local'), 'utf8').split('\n')) {
  const line = raw.trim();
  if (!line || line.startsWith('#') || !line.includes('=')) continue;
  const i = line.indexOf('=');
  env[line.slice(0, i).trim()] = line.slice(i + 1).split('#')[0].trim();
}
if (!env.DB_HOST || env.DB_HOST.includes('100.206')) {
  console.error(`[wms-ddl] DB_HOST=${env.DB_HOST} — 운영 DB. 중단.`);
  process.exit(1);
}
const file = process.argv[2];
if (!file) { console.error('사용: node apply-ddl-dev71.mjs <ddl_m1.sql|ddl_m1_rollback.sql>'); process.exit(1); }
const sqlText = readFileSync(resolve(here, file), 'utf8');
const pool = await new mssql.ConnectionPool({
  server: env.DB_HOST, port: Number(env.DB_PORT || 1433),
  user: env.DB_USER, password: env.DB_PW || env.DB_PASSWORD, database: env.DB_NAME,
  options: { encrypt: false, trustServerCertificate: true },
}).connect();
try {
  await pool.request().batch(sqlText);
  // 주: 브리프 원안은 `LIKE 'EVDM[_]TWMS%' ESCAPE '['` 였으나 실측 결과 공(空)배열을 반환했다.
  // 원인: SQL Server 대괄호 이스케이프(`[_]`)는 ESCAPE 절 없이 그 자체로 리터럴 매치를 수행한다.
  // 여기에 `ESCAPE '['`를 추가로 지정하면 '['가 이스케이프 문자로 재해석되어 `_` 뒤에 리터럴 `]`까지
  // 요구하게 되어 실제 테이블명(`EVDM_TWMSLocation` 등)과 매치되지 않는다(실측: G:\KSYSTEM_AGENT\.superpowers\sdd\task-1-report.md 참조).
  // ESCAPE 절을 제거한 대괄호 단독 표기가 올바르게 동작함을 실측 확인.
  const chk = await pool.request().query(
    "SELECT name FROM sys.tables WHERE name LIKE 'EVDM[_]TWMS%' ORDER BY name");
  console.log('[wms-ddl] 적용 완료. 현재 EVDM_TWMS* 테이블:', chk.recordset.map(r => r.name));
} finally {
  await pool.close();
}
