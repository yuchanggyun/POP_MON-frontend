import { authenticate } from '../../../../lib/erp/auth.mjs';
import { loadPolicy } from '../../../../lib/erp/policy.mjs';
import { signSession, buildSetCookie } from '../../../../lib/erp/session.mjs';
import { loginLimiter, sameOrigin } from '../../../../lib/erp/guard.mjs';
import { recordLoginFailure, recordLoginSuccess } from '../../../../lib/erp/loginState.mjs';

const MSG = {
  NO_USER: '등록되지 않은 사용자입니다.', BAD_PASSWORD: '비밀번호가 틀립니다. 새로 입력하세요!',
  SUSPENDED: '영구정지된 사용자입니다.', EXPIRED: '사용기한이 만료되었습니다.',
  LOCKED: '로그인 실패 횟수 초과로 잠겼습니다. 잠시 후 다시 시도하세요.',
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const { companySeq = 1, userId, password } = req.body || {};
  if (!userId || !password) return res.status(400).json({ error: 'ID/비밀번호 필요' });
  if (!sameOrigin(req)) return res.status(403).json({ error: 'origin' });
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'x').split(',')[0];
  const rl = loginLimiter(`${ip}:${userId || ''}`);
  if (!rl.ok) return res.status(429).json({ error: `잠시 후 다시 시도(${rl.retryAfter}s)` });
  try {
    const policy = await loadPolicy(Number(companySeq));
    const result = await authenticate({ companySeq: Number(companySeq), userId, password }, policy);
    if (!result.ok) {
      // 비밀번호 오류 시 실패 카운터 누적(쓰기 게이트 내부 적용). 정지/만료/잠금은 카운터 미변경.
      // 부기 실패가 로그인 응답을 깨지 않도록 격리(카운터는 자가치유).
      if (result.reason === 'BAD_PASSWORD' && result.user) {
        try { await recordLoginFailure(result.user, policy); }
        catch (e) { console.error('recordLoginFailure error:', e.message); }
      }
      return res.status(401).json({ error: MSG[result.reason] || '로그인 실패' });
    }
    // 성공 시 실패 카운터 초기화(쓰기 게이트 내부). 부기 실패로 유효 로그인을 막지 않는다.
    try { await recordLoginSuccess(result.user); }
    catch (e) { console.error('recordLoginSuccess error:', e.message); }
    const exp = Date.now() + 8 * 60 * 60 * 1000;
    const token = signSession({
      userSeq: result.user.userSeq, empSeq: result.user.empSeq,
      companySeq: result.user.companySeq, userName: result.user.userName, exp,
    });
    res.setHeader('Set-Cookie', buildSetCookie(token));
    res.status(200).json({ user: result.user });
  } catch (e) {
    console.error('login error:', e.message);
    res.status(500).json({ error: '로그인 처리 중 오류' });
  }
}
