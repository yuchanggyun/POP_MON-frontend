// 실행: cd frontend && node lib/erp/__smoke__/erp.smoke.mjs
import { listCompanies } from '../companies.mjs';
import { fetchMenuData, buildTree } from '../menu.mjs';
const co = await listCompanies(); console.log('회사', co.length);
const d = await fetchMenuData(1); const t = buildTree(d);
console.log('기능', t.length, '전체노드', JSON.stringify(t).length, 'bytes');
if (co.length < 1 || t.length < 1) { console.error('SMOKE FAIL'); process.exit(1); }
console.log('SMOKE OK');
