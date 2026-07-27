import { getPool } from '../db.mjs';
const pool = await getPool();
try {
  const r = await pool.request().query(`
    SELECT DISTINCT SpecSerl, OrderInfoSeq FROM evdm_TPDSpecBomOrderBuyReq
    WHERE BizUnit=33 AND SpecSeq=2002240 ORDER BY OrderInfoSeq, SpecSerl`);
  console.log('combos (SpecSerl,OrderInfoSeq) count=', r.recordset.length);
  console.log(r.recordset.slice(0, 40));
  const r2 = await pool.request().query(`
    SELECT DISTINCT OrderInfoSeq FROM evdm_TPDSpecBomOrderBuyReq WHERE BizUnit=33 AND SpecSeq=2002240`);
  console.log('distinct OrderInfoSeq for this spec:', r2.recordset.map((x) => x.OrderInfoSeq));
} finally {
  await pool.close();
}
