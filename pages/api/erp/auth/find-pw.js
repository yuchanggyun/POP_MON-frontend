import { getPool } from '../../../../lib/db.mjs';
import { publicLimiter, sameOrigin } from '../../../../lib/erp/guard.mjs';
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  if (!sameOrigin(req)) return res.status(403).json({ error: 'origin' });
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'x').split(',')[0];
  if (!publicLimiter(ip).ok) return res.status(429).json({ error: '요청이 많습니다. 잠시 후 다시 시도하세요.' });
  const { companySeq = 1, userId, email } = req.body || {};
  if (!userId || !email) return res.status(400).json({ error: 'ID/이메일 필요' });
  try {
    const pool = await getPool();
    const rs = await pool.request().input('c', Number(companySeq)).input('u', userId).input('e', email)
      .query(`SELECT UserSeq, UserName, PwdMailAdder FROM _TCAUser
               WHERE CompanySeq=@c AND UserId=@u AND PwdMailAdder=@e`);
    if (!rs.recordset[0]) return res.status(404).json({ error: '일치하는 사용자가 없습니다.' });
    const mail = rs.recordset[0].PwdMailAdder || '';
    const masked = mail.replace(/^(.).*(@.*)$/, (m, a, b) => a + '***' + b);
    res.status(200).json({ ok: true, message: `확인되었습니다. 등록 이메일: ${masked} (메일 발송은 데스크톱 이용)` });
  } catch (e) { console.error('find-pw error:', e.message); res.status(500).json({ error: '조회 중 오류' }); }
}
