// 사용자 검색 모달 — 재직자, 이름/사번 부분검색 (agent5 §5). 담당자·생성자 필터 공용.
import { useEffect, useState } from 'react';
import styles from './BomHubMrp.module.css';

export default function UserPicker({ open, title, onClose, onPick }) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [err, setErr] = useState(null);
  useEffect(() => { if (open) { setQ(''); setRows([]); setErr(null); } }, [open]);
  // ESC 키 닫기 — open일 때만 리스너 등록, cleanup 필수 (unmount·open 변경 시 잔존 방지)
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);
  if (!open) return null;
  const search = () => {
    if (!q.trim()) return;
    fetch(`/api/bom-hub-mrp/users?q=${encodeURIComponent(q.trim())}`)
      .then((r) => r.json())
      .then((j) => (j.ok ? setRows(j.data.rows) : setErr(j.error)))
      .catch(() => setErr('검색 실패'));
  };
  return (
    <div className={styles.modalBack} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHead}>
          <span>{title || '사용자 선택'}</span>
          <button className={styles.modalClose} onClick={onClose}>✕</button>
        </div>
        <div className={styles.modalBody}>
          <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
            <input autoFocus placeholder="이름 또는 사번" value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && search()} />
            <button className={styles.toolBtn} onClick={search}>검색</button>
          </div>
          {err && <div className={styles.error}>{err}</div>}
          <table className={styles.grid}>
            <thead><tr><th>사용자</th><th>ID</th><th /></tr></thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.UserSeq} className={styles.rowClickable} onClick={() => { onPick(u); onClose(); }}>
                  <td>{u.UserName}</td><td>{u.UserId}</td><td>선택</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
