import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import s from './Erp.module.css';
import { resolvePgmRoute } from '../../lib/erp/pgmRegistry.mjs';
import { requireSession, requireSessionOrRedirect } from '../../lib/erp/reqSession.mjs';

function Node({ node, onOpen, depth }) {
  const [open, setOpen] = useState(depth < 1);
  if (node.leaf) return (
    <div className={s.leaf} style={{ paddingLeft: 12 + depth * 14 }} onClick={() => onOpen(node)}>
      {node.name} {node.readonly && <span className={s.ro}>🔒</span>}
    </div>
  );
  return (
    <div>
      <div className={s.folder} style={{ paddingLeft: 12 + depth * 14 }} onClick={() => setOpen((v) => !v)}>
        {open ? '▾' : '▸'} {node.name}
      </div>
      {open && node.children.map((c) => <Node key={c.seq} node={c} onOpen={onOpen} depth={depth + 1} />)}
    </div>
  );
}

export default function ErpShell() {
  const router = useRouter();
  const [me, setMe] = useState(null);
  const [tree, setTree] = useState([]);
  const [active, setActive] = useState(null);

  useEffect(() => {
    fetch('/api/erp/auth/session').then((r) => { if (!r.ok) throw 0; return r.json(); })
      .then((d) => {
        if (Number(d.user && d.user.userType) === 1002) { router.replace('/osp-work-log'); return; }
        setMe(d.user);
      }).catch(() => router.replace('/erp/login'));
    fetch('/api/erp/menu').then((r) => r.json()).then((d) => setTree(d.tree || [])).catch(() => {});
  }, []);

  const open = (node) => {
    const route = resolvePgmRoute(node.pgmId);
    if (route) window.open(route, '_blank');
    else setActive(node);
  };
  const logout = async () => { await fetch('/api/erp/auth/logout', { method: 'POST' }); router.replace('/erp/login'); };

  if (!me) return null;
  return (
    <div className={s.shell}>
      <header className={s.topbar}>
        <span className={s.logoSm}>K-System Genuine</span>
        <span className={s.spacer} />
        <span>{me.userName}</span>
        <button className={s.logout} onClick={logout}>로그아웃</button>
      </header>
      <div className={s.body}>
        <nav className={s.tree}>{tree.map((n) => <Node key={n.seq} node={n} onOpen={open} depth={0} />)}</nav>
        <main className={s.content}>
          {active ? (
            <div className={s.placeholder}>
              <h2>{active.name}</h2>
              <p>PgmId: <code>{active.pgmId}</code> (PgmSeq {active.pgmSeq})</p>
              <p className={s.wip}>이 화면은 웹으로 준비 중입니다 (미구현).</p>
            </div>
          ) : <div className={s.placeholder}>왼쪽 메뉴에서 화면을 선택하세요.</div>}
        </main>
      </div>
    </div>
  );
}

// SSR 가드(스펙 §7): 무세션→로그인, 벤더(1002)→/osp-work-log(내부 ERP 셸 비노출).
// 클라이언트 useEffect 가드는 방어심화로 유지.
export function getServerSideProps({ req }) {
  const guard = requireSessionOrRedirect(req);
  if (guard.redirect) return guard;
  const sess = requireSession(req);
  if (Number(sess.userType) === 1002) return { redirect: { destination: '/osp-work-log', permanent: false } };
  return { props: {} };
}
