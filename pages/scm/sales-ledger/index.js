// /scm/sales-ledger — 매출장(협력사) 웹 전환 (원화면 2001277). 데이터는 fetch만.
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

// 금액 컬럼은 실측 검산 완료: Price×Qty=CurAmt, CurAmt+CurVAT=TotCurAmt (260행 0불일치).
// (외주용역비 화면의 별칭 교차 결함과 달리 이 SP는 이름과 내용이 일치한다.)
const COLS = [
  { key: 'DelvInDate', label: '입고일자' },
  { key: 'DelvInNo', label: '입고번호' },
  { key: 'CustName', label: '거래처' },
  { key: 'ItemNo', label: '품번' },
  { key: 'ItemName', label: '품명' },
  { key: 'Spec', label: '규격' },
  { key: 'UnitName', label: '단위' },
  { key: 'Qty', label: '수량', num: true },
  { key: 'Price', label: '단가', num: true },
  { key: 'CurAmt', label: '금액', num: true },
  { key: 'CurVAT', label: '부가세', num: true },
  { key: 'TotCurAmt', label: '합계', num: true },
  { key: 'CurrName', label: '통화' },
  { key: 'ExRate', label: '환율', num: true },
  { key: 'PONo', label: '발주번호' },
  { key: 'WHName', label: '창고' },
  { key: 'BizUnitName', label: '사업부문' },
  { key: 'SMDelvInTypeName', label: '입고구분' },
  { key: 'SMAssetKindName', label: '자산구분' },
  { key: 'DeptName', label: '부서' },
  { key: 'EmpName', label: '담당자' },
  { key: 'IsReturn', label: '반품' },
  { key: 'Remark', label: '비고' },
];

const LARGE_HINT = 10000;

export default function ScmSalesLedgerPage() {
  const [filters, setFilters] = useState(() => ({
    ...defaultRange(), itemNo: '', itemName: '', spec: '', poNo: '', delvInNo: '',
  }));
  const [rows, setRows] = useState(null);
  const [scope, setScope] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v !== ''));
      const r = await fetch(`/api/scm/sales-ledger/list?${qs}`);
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
      <Head><title>매출장(협력사) — SCM</title></Head>
      <h1 className={styles.title}>
        매출장(협력사)
        {scope?.forced && <span className={styles.scopeBadge}>내 거래처 데이터만 표시</span>}
      </h1>
      <div className={styles.filters}>
        <div className={styles.field}><label>입고일자 From (YYYYMMDD)</label>
          <input className={styles.input} value={filters.dateFr} onChange={set('dateFr')} /></div>
        <div className={styles.field}><label>입고일자 To</label>
          <input className={styles.input} value={filters.dateTo} onChange={set('dateTo')} /></div>
        <div className={styles.field}><label>입고번호</label>
          <input className={styles.input} value={filters.delvInNo} onChange={set('delvInNo')} /></div>
        <div className={styles.field}><label>발주번호</label>
          <input className={styles.input} value={filters.poNo} onChange={set('poNo')} /></div>
        <div className={styles.field}><label>품번</label>
          <input className={styles.input} value={filters.itemNo} onChange={set('itemNo')} /></div>
        <div className={styles.field}><label>품명</label>
          <input className={styles.input} value={filters.itemName} onChange={set('itemName')} /></div>
        <div className={styles.field}><label>규격</label>
          <input className={styles.input} value={filters.spec} onChange={set('spec')} /></div>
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
