import { listCompanies } from '../../../lib/erp/companies.mjs';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'method' });
  try {
    res.status(200).json({ companies: await listCompanies() });
  } catch (e) {
    console.error('companies error:', e.message);
    res.status(500).json({ error: '회사 목록 조회 실패' });
  }
}
