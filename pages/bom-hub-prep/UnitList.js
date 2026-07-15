// ① 호기 목록 — 회의록 §1-1 영업 미확정件 표에 대응
import { useState, useEffect } from 'react';
import s from './BomHubPrep.module.css';

export default function UnitList({ bizUnit, specSeq, onSelect }) {
  const [rows, setRows] = useState([]);
  const [openOnly, setOpenOnly] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true); setError('');
    fetch(`/api/bom-hub-prep/units?bizUnit=${bizUnit}&specSeq=${specSeq}&openOnly=${openOnly ? 1 : 0}`)
      .then((r) => r.json())
      .then((j) => { if (j.ok) setRows(j.data.rows || []); else setError(j.error); })
      .catch(() => setError('호기 목록 조회 실패'))
      .finally(() => setLoading(false));
  }, [bizUnit, specSeq, openOnly]);

  return (
    <section>
      <div className={s.toolbar}>
        <label className={s.check}>
          <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} />
          미출하만
        </label>
        <span className={s.count}>{loading ? '조회중…' : `${rows.length}대`}</span>
      </div>
      {error && <p className={s.error}>{error}</p>}
      <table className={s.table}>
        <thead>
          <tr>
            <th>제품명</th><th>제작호기</th><th>판매지역</th>
            <th>사양품번 제공</th><th>구매 미조치</th><th>최근 변경</th><th>출하</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((u) => (
            <tr key={u.OrderInfoSeq} className={s.row} onClick={() => onSelect(u)}>
              <td>{u.ModelName}</td>
              <td className={s.serial}>{u.SerialNo}</td>
              <td>{u.SalesArea}</td>
              <td>
                {u.WithItem}/{u.GroupRows}
                <span className={s.rate}> ({Math.round((u.ItemRate || 0) * 100)}%)</span>
              </td>
              <td>{u.PuPending > 0 ? <span className={s.badgePending}>{u.PuPending}</span> : <span className={s.badgeOk}>0</span>}</td>
              <td>{u.LastChanged ? String(u.LastChanged).slice(0, 10) : ''}</td>
              <td>{u.DvDate || ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
