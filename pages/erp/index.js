import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import s from './Erp.module.css';
import { resolvePgmRoute } from '../../lib/erp/pgmRegistry.mjs';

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

function SqlPanel({ pgmSeq }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(false);
  const [sp, setSp] = useState(null);
  useEffect(() => {
    setData(null); setErr(false); setSp(null);
    fetch(`/api/erp/screen-sql?pgmSeq=${pgmSeq}`)
      .then((r) => { if (!r.ok) throw 0; return r.json(); })
      .then(setData).catch(() => setErr(true));
  }, [pgmSeq]);
  const openSp = (name) => {
    setSp({ name, loading: true });
    fetch(`/api/erp/sp-source?name=${encodeURIComponent(name)}`)
      .then((r) => { if (!r.ok) throw 0; return r.json(); })
      .then((d) => setSp({ name, definition: d.definition }))
      .catch(() => setSp({ name, error: true }));
  };
  if (err) return <div className={s.wip}>SQL 조회 실패</div>;
  if (!data) return <div className={s.wip}>불러오는 중…</div>;
  const empty = !data.sps || data.sps.length === 0;
  return (
    <div className={s.sqlwrap}>
      <div className={s.splist}>
        {empty && <div className={s.wip}>연결된 SP 없음 — 조회전용이거나 Lua가 런타임에 결정합니다.</div>}
        {data.sps.map((g, i) => (
          <div key={i} className={s.spgroup}>
            <div className={s.spgroupHead}>액션 #{g.pgmMethodSeq} (실행 {g.executeSeq}){g.target ? ` · ${g.target}` : ''}</div>
            {g.steps.map((st, j) => (
              <div key={j} className={s.spitem} onClick={() => openSp(st.sp)}>{st.orderSeq}. {st.sp}</div>
            ))}
          </div>
        ))}
        {data.lua && data.lua.length > 0 && (
          <details className={s.luabox}>
            <summary>Lua ({data.lua.length}) — 런타임에 SP를 결정할 수 있음(정적 해석 아님)</summary>
            {data.lua.map((l, i) => <pre key={i} className={s.luapre}>{l.lua}</pre>)}
          </details>
        )}
      </div>
      <div className={s.spbody}>
        {sp ? (
          <>
            <div className={s.spgroupHead}>{sp.name}</div>
            {sp.loading ? <div className={s.wip}>불러오는 중…</div>
             : sp.error ? <div className={s.wip}>SP 소스 조회 실패</div>
             : <pre className={s.spsrc}>{sp.definition}</pre>}
          </>
        ) : <div className={s.wip}>SP를 클릭하면 소스가 표시됩니다.</div>}
      </div>
    </div>
  );
}

export default function ErpShell() {
  const router = useRouter();
  const [me, setMe] = useState(null);
  const [tree, setTree] = useState([]);
  const [active, setActive] = useState(null);
  const [tab, setTab] = useState('screen');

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
    else { setActive(node); setTab('screen'); }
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
            <div className={s.panel}>
              <div className={s.tabstrip}>
                <button className={tab === 'screen' ? s.tabOn : s.tab} onClick={() => setTab('screen')}>화면</button>
                <button className={tab === 'sql' ? s.tabOn : s.tab} onClick={() => setTab('sql')}>SQL</button>
              </div>
              {tab === 'screen' ? (
                <div className={s.placeholder}>
                  <h2>{active.name}</h2>
                  <p>PgmId: <code>{active.pgmId}</code> (PgmSeq {active.pgmSeq})</p>
                  <p className={s.wip}>이 화면은 웹으로 준비 중입니다 (미구현).</p>
                </div>
              ) : <SqlPanel pgmSeq={active.pgmSeq} />}
            </div>
          ) : <div className={s.placeholder}>왼쪽 메뉴에서 화면을 선택하세요.</div>}
        </main>
      </div>
    </div>
  );
}

// SSR 가드(스펙 §7): 무세션→로그인, 벤더(1002)→/osp-work-log(내부 ERP 셸 비노출).
// 클라이언트 useEffect 가드는 방어심화로 유지.
export async function getServerSideProps({ req }) {
  const { requireSession } = await import('../../lib/erp/reqSession.mjs');
  const sess = requireSession(req);
  if (!sess) return { redirect: { destination: '/erp/login', permanent: false } };
  if (Number(sess.userType) === 1002) return { redirect: { destination: '/osp-work-log', permanent: false } };
  return { props: {} };
}
