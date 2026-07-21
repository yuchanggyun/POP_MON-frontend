// /scm/deal-statements — 거래명세서현황(협력사) 웹 전환 (원화면 2000955).
// 데이터는 fetch만 — 서버 모듈 직접 import 금지. 협력사 세션이면 scope.forced 배지 표시.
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
  const fr = new Date(to.getTime() - 29 * 86400000); // 최근 30일
  return { dateFr: ymd(fr), dateTo: ymd(to) };
}

// 표시 컬럼 — 원화면 그리드 대응(구현 시 원화면과 육안 대조 후 라벨만 조정 가능, 키는 SP 출력 그대로)
const COLS = [
  { key: 'DealNo', label: '명세서번호' },
  { key: 'PONo', label: '발주번호' },
  { key: 'ItemNo', label: '품번' },
  { key: 'ItemName', label: '품명' },
  { key: 'DelvQty', label: '납품수량', num: true },
  { key: 'DelevDate', label: '납품일자' },
  { key: 'CustSeq', label: '거래처', num: true },
];

export default function ScmDealStatementsPage() {
  const [filters, setFilters] = useState(() => ({ ...defaultRange(), itemNo: '', itemName: '', dealNo: '', poNo: '' }));
  const [rows, setRows] = useState(null);
  const [scope, setScope] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v !== ''));
      const r = await fetch(`/api/scm/deal-statements/list?${qs}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      setRows(j.rows); setScope(j.scope);
    } catch (e) {
      setError(e.message); setRows(null);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => { load(); /* 초기 1회 */ }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className={styles.page}>
      <Head><title>거래명세서현황(협력사) — SCM</title></Head>
      <h1 className={styles.title}>
        거래명세서현황(협력사)
        {scope?.forced && <span className={styles.scopeBadge}>내 거래처 데이터만 표시</span>}
      </h1>
      <div className={styles.filters}>
        <div className={styles.field}><label>납품일 From (YYYYMMDD)</label>
          <input className={styles.input} value={filters.dateFr} onChange={set('dateFr')} /></div>
        <div className={styles.field}><label>납품일 To</label>
          <input className={styles.input} value={filters.dateTo} onChange={set('dateTo')} /></div>
        <div className={styles.field}><label>품번</label>
          <input className={styles.input} value={filters.itemNo} onChange={set('itemNo')} /></div>
        <div className={styles.field}><label>품명</label>
          <input className={styles.input} value={filters.itemName} onChange={set('itemName')} /></div>
        <div className={styles.field}><label>명세서번호</label>
          <input className={styles.input} value={filters.dealNo} onChange={set('dealNo')} /></div>
        <div className={styles.field}><label>발주번호</label>
          <input className={styles.input} value={filters.poNo} onChange={set('poNo')} /></div>
        <button className={styles.btn} onClick={load} disabled={loading}>{loading ? '조회 중…' : '조회'}</button>
      </div>
      {error && <div className={styles.error}>{error}</div>}
      {rows && (
        <>
          <div className={styles.count}>{rows.length.toLocaleString()}건</div>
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
