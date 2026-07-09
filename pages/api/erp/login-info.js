import { requireSession } from '../../../lib/erp/reqSession.mjs';
import { getPool } from '../../../lib/db.mjs';
export default async function handler(req, res) {
  const sess = requireSession(req);
  if (!sess) return res.status(401).json({ error: 'no session' });
  try {
    const pool = await getPool();
    const rs = await pool.request().input('u', sess.userSeq).query(
      `SELECT co.CompanySeq, co.CompanyName FROM _TCACompany co
         JOIN _TCACompanyMultiUser mu ON mu.CompanySeq=co.CompanySeq AND mu.UserSeq=@u
       UNION SELECT us.CompanySeq, co2.CompanyName FROM _TCAUser us
         JOIN _TCACompany co2 ON co2.CompanySeq=us.CompanySeq WHERE us.UserSeq=@u
       ORDER BY co.CompanySeq`);
    res.status(200).json({ companies: rs.recordset });
  } catch (e) { console.error('login-info error:', e.message); res.status(500).json({ error: '조회 중 오류' }); }
}
