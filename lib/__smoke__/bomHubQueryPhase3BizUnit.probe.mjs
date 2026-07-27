import { getPool } from '../db.mjs';
import { querySpecStructures } from '../bomHub.mjs';
const pool = await getPool();
try {
  const rows = await querySpecStructures(pool);
  const biz33 = rows.filter((r) => r.BizUnit === 33);
  console.log('BizUnit=33 spec rows count=', biz33.length);
  console.log('BizUnitName for 33:', biz33[0]?.BizUnitName);
  console.log('sample specs:', biz33.slice(0, 5).map((r) => ({ SpecSeq: r.SpecSeq, SpecName: r.SpecName })));
  const distinctBiz = [...new Map(rows.map((r) => [r.BizUnit, r.BizUnitName])).entries()];
  console.log('all distinct BizUnit/Name:', distinctBiz);
} finally {
  await pool.close();
}
