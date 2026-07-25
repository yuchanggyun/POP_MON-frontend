import { getPool } from '../db.mjs';
const pool = await getPool();
try {
  const r1 = await pool.request().query(`
    SELECT DISTINCT SpecSerl FROM evdm_TPDSpecBomOrderBuyReq
    WHERE BizUnit=33 AND SpecSeq=2002240 AND OrderInfoSeq=1354`);
  console.log('distinct SpecSerl for OrderInfoSeq=1354 (evdm_TPDSpecBomOrderBuyReq):', r1.recordset);

  const r2 = await pool.request().query(`
    SELECT DISTINCT SpecSerl FROM Evdm_TPDSpecD WHERE CompanySeq=1 AND SpecSeq=2002240 ORDER BY SpecSerl`);
  console.log('Evdm_TPDSpecD SpecSerl for SpecSeq=2002240:', r2.recordset);

  const r3 = await pool.request().query(`
    SELECT name FROM sys.columns WHERE object_id = OBJECT_ID('Evdm_TPDSpecOrderInfoItem')`);
  console.log('Evdm_TPDSpecOrderInfoItem cols:', r3.recordset.map((c) => c.name).join(', '));

  const r4 = await pool.request().query(`
    SELECT TOP 5 * FROM Evdm_TPDSpecOrderInfoItem WHERE OrderInfoSeq=1354`);
  console.log('Evdm_TPDSpecOrderInfoItem rows for OrderInfoSeq=1354:', JSON.stringify(r4.recordset, null, 2));

  const r5 = await pool.request().query(`
    SELECT name FROM sys.tables WHERE name LIKE '%SpecOrderInfo%' ORDER BY name`);
  console.log('tables LIKE %SpecOrderInfo%:', r5.recordset.map((t) => t.name).join(', '));
} finally {
  await pool.close();
}
