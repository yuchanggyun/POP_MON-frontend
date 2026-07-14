import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import s from './Erp.module.css';

export default function ErpLogin() {
  const router = useRouter();
  const panel = router.query.panel; // 'pw' | 'info' | undefined
  const [companies, setCompanies] = useState([]);
  const [companySeq, setCompanySeq] = useState(1);
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [caps, setCaps] = useState(false);
  const [err, setErr] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);

  // 비밀번호 변경 폼 상태
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [newPw2, setNewPw2] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');

  // 비밀번호 찾기 폼 상태
  const [findId, setFindId] = useState('');
  const [findEmail, setFindEmail] = useState('');
  const [findMsg, setFindMsg] = useState('');
  const [findErr, setFindErr] = useState('');

  // 로그인 정보관리 상태
  const [infoCompanies, setInfoCompanies] = useState(null);
  const [infoErr, setInfoErr] = useState('');

  useEffect(() => {
    fetch('/api/erp/companies').then((r) => r.json()).then((d) => {
      setCompanies(d.companies || []);
      if (d.companies?.length) setCompanySeq(d.companies[0].companySeq);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (panel !== 'info') return;
    setInfoErr(''); setInfoCompanies(null);
    fetch('/api/erp/login-info').then(async (r) => {
      const d = await r.json();
      if (!r.ok) { setInfoErr(d.error || '조회 실패'); return; }
      setInfoCompanies(d.companies || []);
    }).catch(() => setInfoErr('네트워크 오류'));
  }, [panel]);

  const onKey = (e) => setCaps(e.getModifierState && e.getModifierState('CapsLock'));

  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const r = await fetch('/api/erp/auth/login', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ companySeq, userId, password }),
      });
      if (r.ok) {
        const rt = router.query.returnTo;
        const dest = (typeof rt === 'string' && rt.startsWith('/') && !rt.startsWith('//')) ? rt : '/erp';
        router.push(dest);
      }
      else { const d = await r.json(); setErr(d.error || '로그인 실패'); }
    } catch { setErr('네트워크 오류'); } finally { setBusy(false); }
  };

  const submitChangePw = async (e) => {
    e.preventDefault(); setPwErr(''); setPwMsg('');
    if (newPw !== newPw2) { setPwErr('신규 비밀번호가 일치하지 않습니다.'); return; }
    setBusy(true);
    try {
      const r = await fetch('/api/erp/auth/change-pw', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ currentPw: curPw, newPw }),
      });
      const d = await r.json();
      if (r.ok) setPwMsg(d.message || '변경되었습니다.');
      else setPwErr(d.error || '변경 실패');
    } catch { setPwErr('네트워크 오류'); } finally { setBusy(false); }
  };

  const submitFindPw = async (e) => {
    e.preventDefault(); setFindErr(''); setFindMsg('');
    setBusy(true);
    try {
      const r = await fetch('/api/erp/auth/find-pw', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ companySeq, userId: findId, email: findEmail }),
      });
      const d = await r.json();
      if (r.ok) setFindMsg(d.message || '확인되었습니다.');
      else setFindErr(d.error || '조회 실패');
    } catch { setFindErr('네트워크 오류'); } finally { setBusy(false); }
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
      {panel === 'pw' && (
        <div className={s.mgmtPanel}>
          <a className={s.mgmtClose} onClick={() => router.push('/erp/login')}>닫기 / 뒤로</a>
          <div>
            <h3>비밀번호 변경</h3>
            <form onSubmit={submitChangePw}>
              <label className={s.field}><span>현재비번</span>
                <input type="password" value={curPw} onChange={(e) => setCurPw(e.target.value)} />
              </label>
              <label className={s.field}><span>신규비번</span>
                <input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} />
              </label>
              <label className={s.field}><span>확인</span>
                <input type="password" value={newPw2} onChange={(e) => setNewPw2(e.target.value)} />
              </label>
              <button disabled={busy} type="submit">변경</button>
              {pwMsg && <div className={s.caps}>{pwMsg}</div>}
              {pwErr && <div className={s.err}>{pwErr}</div>}
            </form>
          </div>
          <div>
            <h3>비밀번호 찾기</h3>
            <form onSubmit={submitFindPw}>
              <label className={s.field}><span>아이디</span>
                <input value={findId} onChange={(e) => setFindId(e.target.value)} />
              </label>
              <label className={s.field}><span>이메일</span>
                <input value={findEmail} onChange={(e) => setFindEmail(e.target.value)} />
              </label>
              <button disabled={busy} type="submit">찾기</button>
              {findMsg && <div className={s.caps}>{findMsg}</div>}
              {findErr && <div className={s.err}>{findErr}</div>}
            </form>
          </div>
        </div>
      )}
      {panel === 'info' && (
        <div className={s.mgmtPanel}>
          <a className={s.mgmtClose} onClick={() => router.push('/erp/login')}>닫기 / 뒤로</a>
          <div>
            <h3>로그인 정보관리</h3>
            {infoErr && <div className={s.err}>{infoErr}</div>}
            {!infoErr && !infoCompanies && <div className={s.caps}>조회 중...</div>}
            {infoCompanies && (
              <ul>
                {infoCompanies.map((c) => <li key={c.CompanySeq}>{c.CompanyName}</li>)}
              </ul>
            )}
          </div>
        </div>
      )}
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
