import { getPool } from '../db.mjs';

export function buildTree({ functions, processes, leaves }) {
  const byFn = new Map();
  for (const f of functions) byFn.set(f.MenuFunctionSeq, {
    kind: 'function', seq: f.MenuFunctionSeq, name: (f.MenuFunctionName || '').trim(),
    sort: f.MenuFunctionSort, children: [], _nodes: new Map(),
  });
  // 프로세스 노드 생성
  for (const p of processes) {
    const fn = byFn.get(p.MenuFunctionSeq); if (!fn) continue;
    fn._nodes.set(p.MenuProcessSeq, {
      kind: 'folder', seq: p.MenuProcessSeq, parent: p.ParentMenuProcessSeq,
      name: (p.MenuProcessName || '').trim(), sort: p.ProcessSort, children: [],
    });
  }
  // 프로세스 부모연결
  for (const fn of byFn.values()) {
    for (const node of fn._nodes.values()) {
      if (node.parent && fn._nodes.has(node.parent)) fn._nodes.get(node.parent).children.push(node);
      else fn.children.push(node);
    }
  }
  // 리프(화면) 부착
  for (const lf of leaves) {
    const fn = byFn.get(lf.MenuFunctionSeq); if (!fn) continue;
    const parent = fn._nodes.get(lf.MenuProcessSeq) || fn;
    parent.children.push({
      kind: 'leaf', leaf: true, seq: 90000000 + lf.PgmSeq, sort: lf.MenuSeq,
      pgmSeq: lf.PgmSeq, pgmId: (lf.PgmId || '').trim(), name: (lf.Caption || '').trim(),
      pgmType: lf.PgmType, secu: lf.secu, children: [],
    });
  }
  const sortRec = (n) => { n.children.sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || a.seq - b.seq);
    n.children.forEach(sortRec); delete n._nodes; return n; };
  return [...byFn.values()].sort((a, b) => a.sort - b.sort).map(sortRec);
}

export function applyPermission(tree, secuMap) {
  const walk = (nodes) => nodes
    .map((n) => {
      if (n.leaf) {
        const s = secuMap.get(n.pgmSeq);
        if (!s) return null;
        return { ...n, readonly: s === '2' };
      }
      const kids = walk(n.children || []);
      if (kids.length === 0) return null; // 빈 폴더/기능 제거
      return { ...n, children: kids };
    })
    .filter(Boolean);
  return walk(tree);
}

export async function fetchUserPgmSecu(companySeq, userSeq) {
  const pool = await getPool();
  const rs = await pool.request().input('c', companySeq).input('u', userSeq).query(
    `SELECT gs.PgmSeq, MIN(CASE gs.Secu WHEN '1' THEN 1 ELSE 2 END) AS Eff
       FROM _TCAGroupMember gm
       JOIN _TCAGroupSecu gs ON gm.CompanySeq=gs.CompanySeq AND gm.GroupSeq=gs.GroupSeq
      WHERE gm.CompanySeq=@c AND gm.UserSeq=@u
      GROUP BY gs.PgmSeq`);
  const map = new Map();
  for (const r of rs.recordset) map.set(r.PgmSeq, r.Eff === 1 ? '1' : '2');
  return map;
}

export async function getUserMenu(companySeq, userSeq) {
  const { functions, processes, leaves } = await fetchMenuData(companySeq);
  const secu = await fetchUserPgmSecu(companySeq, userSeq);
  const full = buildTree({ functions, processes, leaves });
  return applyPermission(full, secu);
}

export async function fetchMenuData(companySeq, userSeq = null) {
  const pool = await getPool();
  const fns = await pool.request().input('c', companySeq).query(
    `SELECT MenuFunctionSeq, MenuFunctionName, MenuFunctionSort
       FROM _TCAMenuFunction WHERE CompanySeq=@c AND Visible='1' ORDER BY MenuFunctionSort`);
  const procs = await pool.request().input('c', companySeq).query(
    `SELECT MenuFunctionSeq, MenuProcessSeq, ParentMenuProcessSeq, MenuProcessName, ProcessSort
       FROM _TCAMenuProcess WHERE CompanySeq=@c`);
  const leaves = await pool.request().input('c', companySeq).query(
    `SELECT m.MenuFunctionSeq, m.MenuProcessSeq, m.MenuSeq, m.PgmSeq,
            pg.PgmId, pg.Caption, pg.PgmType
       FROM _TCAMenu m JOIN _TCAPgm pg ON pg.PgmSeq=m.PgmSeq
      WHERE m.CompanySeq=@c`);
  return { functions: fns.recordset, processes: procs.recordset, leaves: leaves.recordset };
}
