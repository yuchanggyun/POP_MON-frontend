import { getPool } from '../db.mjs';
import { execQuerySp } from '../ksXml.mjs';

const pool = await getPool();
try {
  const rows = await execQuerySp(pool, 'Evdm_SPDSpecMQuery_WEB', { BizUnit: 0, SpecSeq: 0 });
  console.log('rowCount:', rows.length);
  if (rows.length) {
    console.log('컬럼명:', Object.keys(rows[0]).sort().join(', '));
    console.log('SpecSerl 존재?', Object.prototype.hasOwnProperty.call(rows[0], 'SpecSerl'));
    const cpRows = rows.filter((r) => r.SpecSeq === 2002240);
    console.log('SpecSeq=2002240 매칭 행 수:', cpRows.length);
    if (cpRows.length) console.log(JSON.stringify(cpRows.slice(0, 3), null, 2));
  }
} finally {
  await pool.close();
}
