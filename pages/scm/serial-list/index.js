// /scm/serial-list — 거래명세서 SerialNo 조회 웹 전환 (원화면 2003134). 데이터는 fetch만.
import { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import styles from '../Scm.module.css';

function ymd(d) {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}${mm}${dd}`;
}
function defaultRange() {
  const to = new Date();
  const fr = new Date(to.getTime() - 30 * 86400000);
  return { dateFr: ymd(fr), dateTo: ymd(to) };
}

const COLS = [
  { key: 'DealNo', label: '명세서번호' },
  { key: 'DelevDate', label: '납품일' },
  { key: 'ItemNo', label: '품번' },
  { key: 'ItemName', label: '품명' },
  { key: 'SerialNo', label: 'SerialNo' },
  // 순번이므로 천단위 구분자를 붙이지 않는다(num 지정 시 2,576,525 처럼 표시됨 — 렌더 육안검증 지적)
  { key: 'SCMInvoiceSeq', label: '명세서순번' },
];

const LARGE_HINT = 10000;

export default function ScmSerialListPage() {
  const [filters, setFilters] = useState(() => ({
    ...defaultRange(), dealNo: '', serialNo: '', itemName: '',
  }));
  const [rows, setRows] = useState(null);
  const [scope, setScope] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v !== ''));
      const r = await fetch(`/api/scm/serial-list/list?${qs}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      setRows(j.rows); setScope(j.scope);
    } catch (e) {
      setError(e.message); setRows(null);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className={styles.page}>
      <Head><title>거래명세서 SerialNo 조회 — SCM</title></Head>
      <h1 className={styles.title}>
        거래명세서 SerialNo 조회
        {scope?.forced && <span className={styles.scopeBadge}>내 거래처 데이터만 표시</span>}
      </h1>
      <div className={styles.filters}>
        <div className={styles.field}><label>명세서일자 From (YYYYMMDD)</label>
          <input className={styles.input} value={filters.dateFr} onChange={set('dateFr')} /></div>
        <div className={styles.field}><label>명세서일자 To</label>
          <input className={styles.input} value={filters.dateTo} onChange={set('dateTo')} /></div>
        <div className={styles.field}><label>명세서번호</label>
          <input className={styles.input} value={filters.dealNo} onChange={set('dealNo')} /></div>
        <div className={styles.field}><label>SerialNo</label>
          <input className={styles.input} value={filters.serialNo} onChange={set('serialNo')} /></div>
        {/* 원화면은 "품번"으로 표기하나 SP는 실제로 품명에 매칭한다(probe §1) — 실동작대로 라벨링 */}
        <div className={styles.field}><label>품명</label>
          <input className={styles.input} value={filters.itemName} onChange={set('itemName')} /></div>
        <button className={styles.btn} onClick={load} disabled={loading}>{loading ? '조회 중…' : '조회'}</button>
      </div>
      {error && <div className={styles.error}>{error}</div>}
      {rows && (
        <>
          <div className={styles.count}>
            {rows.length.toLocaleString()}건
            {rows.length >= LARGE_HINT && ' — 건수가 많습니다. 기간이나 조건을 좁히면 빨라집니다.'}
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr>{COLS.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    {COLS.map((c) => (
                      <td key={c.key} className={c.num ? styles.num : undefined}>
                        {c.num && typeof r[c.key] === 'number' ? r[c.key].toLocaleString() : String(r[c.key] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && <div className={styles.empty}>조회 결과가 없습니다</div>}
          </div>
        </>
      )}
    </div>
  );
}
