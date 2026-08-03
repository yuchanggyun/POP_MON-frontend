// 초안 CSV → EVDM_TWMSLocation(.71) 일괄 INSERT. 멱등(기존 코드 skip). 운영 차단 가드.
// 실행: node scripts/wms/import-draft-locations.mjs <userSeq>
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import mssql from 'mssql';
import { LOCATION_TYPE, LOC_STATUS } from '../../lib/wmsCodes.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const env = {};
for (const raw of readFileSync(resolve(root, '.env.dev71.local'), 'utf8').split('\n')) {
  const line = raw.trim();
  if (!line || line.startsWith('#') || !line.includes('=')) continue;
  const i = line.indexOf('=');
  env[line.slice(0, i).trim()] = line.slice(i + 1).split('#')[0].trim();
}
if (!env.DB_HOST || env.DB_HOST.includes('100.206')) { console.error('운영 DB 차단'); process.exit(1); }
const userSeq = Number(process.argv[2]);
if (!Number.isInteger(userSeq) || userSeq <= 0) { console.error('사용: node import-draft-locations.mjs <userSeq>'); process.exit(1); }

const lines = readFileSync(resolve(here, 'out/draft_locations_782.csv'), 'utf8').split('\n').slice(1).filter(Boolean);
const pool = await new mssql.ConnectionPool({
  server: env.DB_HOST, port: Number(env.DB_PORT || 1433), user: env.DB_USER,
  password: env.DB_PW || env.DB_PASSWORD, database: env.DB_NAME,
  options: { encrypt: false, trustServerCertificate: true },
}).connect();
let inserted = 0, skipped = 0;
for (const line of lines) {
  const [code, zone, rack, cell, levelNo] = line.split(',');
  const r = pool.request();
  r.input('Code', mssql.NVarChar(50), code); r.input('Zone', mssql.NVarChar(10), zone);
  r.input('Rack', mssql.NVarChar(10), rack); r.input('Cell', mssql.NVarChar(10), cell || '');
  r.input('LevelNo', mssql.NVarChar(10), levelNo); r.input('UserSeq', mssql.Int, userSeq);
  r.input('Type', mssql.Int, LOCATION_TYPE.STORAGE); r.input('Status', mssql.Int, LOC_STATUS.DRAFT);
  const rs = await r.query(`
    IF NOT EXISTS (SELECT 1 FROM EVDM_TWMSLocation WHERE LocationCode=@Code)
    BEGIN
      INSERT INTO EVDM_TWMSLocation (CompanySeq, WHSeq, Zone, Rack, Cell, LevelNo, LocationCode, LocationType, Status, SortOrder, IsUse, LastUserSeq)
      VALUES (1, 782, @Zone, @Rack, @Cell, @LevelNo, @Code, @Type, @Status, 0, '1', @UserSeq);
      SELECT 1 AS ins;
    END ELSE SELECT 0 AS ins;`);
  rs.recordset[0].ins ? inserted++ : skipped++;
}
const total = await pool.request().query('SELECT COUNT(*) AS n FROM EVDM_TWMSLocation WHERE WHSeq=782');
console.log(`inserted=${inserted} skipped=${skipped} total(782)=${total.recordset[0].n}`);
await pool.close();
