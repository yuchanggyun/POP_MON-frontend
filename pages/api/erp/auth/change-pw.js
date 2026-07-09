import { requireSession } from '../../../../lib/erp/reqSession.mjs';
import { loadPolicy, validateNewPassword } from '../../../../lib/erp/policy.mjs';
import { hashPassword } from '../../../../lib/erp/hash.mjs';
import { getPool } from '../../../../lib/db.mjs';
import { loginLimiter, sameOrigin } from '../../../../lib/erp/guard.mjs';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  if (!sameOrigin(req)) return res.status(403).json({ error: 'origin' });
  const sess = requireSession(req);
  if (!sess) return res.status(401).json({ error: 'no session' });
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'x').split(',')[0];
  const rl = loginLimiter(`${ip}:${sess.userSeq || ''}`);
  if (!rl.ok) return res.status(429).json({ error: `잠시 후 다시 시도(${rl.retryAfter}s)` });
  const { currentPw, newPw } = req.body || {};
  if (!currentPw || !newPw) return res.status(400).json({ error: '현재/신규 비밀번호 필요' });
  try {
    const policy = await loadPolicy(sess.companySeq);
    const v = validateNewPassword(newPw, policy);
    if (!v.ok) return res.status(400).json({ error: v.reason === 'MIN_LEN' ? `최소 ${policy.pwdMinLen}자 이상` : '영문+숫자 혼합 필요' });
    const pool = await getPool();
    // 현재 비번 확인
    const cur = await pool.request().input('c', sess.companySeq).input('u', sess.userSeq)
      .query('SELECT LoginPwd FROM _TCAUser WHERE CompanySeq=@c AND UserSeq=@u');
    if (!cur.recordset[0] || (cur.recordset[0].LoginPwd || '').trim() !== hashPassword(currentPw))
      return res.status(401).json({ error: '현재 비밀번호가 틀립니다.' });
    if (process.env.ERP_AUTH_WRITE !== 'on')
      return res.status(200).json({ ok: true, gated: true, message: '쓰기 게이트 OFF — 실제 변경 미실행(검증만 통과)' });
    await pool.request().input('c', sess.companySeq).input('u', sess.userSeq).input('p', hashPassword(newPw))
      .query(`UPDATE _TCAUser SET LoginPwd=@p, PwdChgDate=CONVERT(CHAR(8),GETDATE(),112),
                     LoginFailCnt=0, LoginFailFirstTime=NULL WHERE CompanySeq=@c AND UserSeq=@u`);
    res.status(200).json({ ok: true });
  } catch (e) { console.error('change-pw error:', e.message); res.status(500).json({ error: '변경 중 오류' }); }
}
