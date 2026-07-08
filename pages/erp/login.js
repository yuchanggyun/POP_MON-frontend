import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import s from './Erp.module.css';

export default function ErpLogin() {
  const router = useRouter();
  const [companies, setCompanies] = useState([]);
  const [companySeq, setCompanySeq] = useState(1);
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [caps, setCaps] = useState(false);
  const [err, setErr] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/erp/companies').then((r) => r.json()).then((d) => {
      setCompanies(d.companies || []);
      if (d.companies?.length) setCompanySeq(d.companies[0].companySeq);
    }).catch(() => {});
  }, []);

  const onKey = (e) => setCaps(e.getModifierState && e.getModifierState('CapsLock'));

  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const r = await fetch('/api/erp/auth/login', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ companySeq, userId, password }),
      });
      if (r.ok) router.push('/erp');
      else { const d = await r.json(); setErr(d.error || '로그인 실패'); }
    } catch { setErr('네트워크 오류'); } finally { setBusy(false); }
  };

  return (
    <div className={s.loginRoot}>
      <button className={s.closeBtn} onClick={() => window.close()} aria-label="닫기">×</button>
      <div className={s.brandCorner}>영림원소프트랩</div>
      <div className={s.loginInner}>
        <div className={s.brandZone}>
          <div className={s.cube} aria-hidden />
          <div className={s.kstitle}>K-System<span className={s.genuine}>Genuine</span></div>
        </div>
        <form className={s.formZone} onSubmit={submit}>
          <label className={s.field}><span>회사명</span>
            <select value={companySeq} onChange={(e) => setCompanySeq(Number(e.target.value))}>
              {companies.map((c) => <option key={c.companySeq} value={c.companySeq}>{c.companyName}</option>)}
            </select>
          </label>
          <label className={s.field}><span>아이디</span>
            <input value={userId} onChange={(e) => setUserId(e.target.value)} onKeyUp={onKey} autoFocus />
          </label>
          <div className={s.pwRow}>
            <label className={s.field}><span>패스워드</span>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyUp={onKey} />
            </label>
            <button className={s.loginBtn} disabled={busy} type="submit">Login</button>
          </div>
          {caps && <div className={s.caps}>&lt;Caps Lock&gt;이 켜져 있습니다.</div>}
          {err && <div className={s.err}>{err}</div>}
        </form>
      </div>
      <div className={s.expandBar} onClick={() => setExpanded((v) => !v)}>
        <span className={s.chev}>{expanded ? '∧' : '∨'}</span>
        {expanded && (
          <div className={s.expandPanel} onClick={(e) => e.stopPropagation()}>
            <a onClick={() => router.push('/erp/login?panel=info')}>로그인 정보관리</a>
            <a onClick={() => router.push('/erp/login?panel=pw')}>비밀번호관리</a>
          </div>
        )}
      </div>
    </div>
  );
}
