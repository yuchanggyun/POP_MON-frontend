import { requireSession } from '../../../lib/erp/reqSession.mjs';
import { getUserMenu } from '../../../lib/erp/menu.mjs';
import { getMenuCached, setMenuCached } from '../../../lib/erp/menuCache.mjs';

export default async function handler(req, res) {
  const s = requireSession(req);
  if (!s) return res.status(401).json({ error: 'no session' });
  try {
    const key = `${s.companySeq}:${s.userSeq}`;
    const now = Date.now();
    let tree = getMenuCached(key, now);
    if (!tree) {
      tree = await getUserMenu(s.companySeq, s.userSeq);
      setMenuCached(key, tree, now);
    }
    res.status(200).json({ tree });
  } catch (e) {
    console.error('menu error:', e.message);
    res.status(500).json({ error: '메뉴 조회 실패' });
  }
}
