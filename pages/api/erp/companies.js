import { listCompanies } from '../../../lib/erp/companies.mjs';
import { publicLimiter } from '../../../lib/erp/guard.mjs';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'method' });
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'x').split(',')[0];
  if (!publicLimiter(ip).ok) return res.status(429).json({ error: '요청이 많습니다.' });
  try {
    res.status(200).json({ companies: await listCompanies() });
  } catch (e) {
    console.error('companies error:', e.message);
    res.status(500).json({ error: '회사 목록 조회 실패' });
  }
}
