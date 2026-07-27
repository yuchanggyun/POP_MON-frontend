// /scm/osp-service-fees — 외주용역비 전표 현황(SCM) 웹 전환 (원화면 2002726). 데이터는 fetch만.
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
  { key: 'WorkDate', label: '작업일자' },
  { key: 'OutCustName', label: '외주처' },
  { key: 'WorkOrderNo', label: '작업지시번호' },
  { key: 'GoodItemNo', label: '품번' },
  { key: 'GoodItemName', label: '품명' },
  { key: 'GoodItemSpec', label: '규격' },
  { key: 'ProcName', label: '공정' },
  { key: 'WorkCenterName', label: '워크센터' },
  { key: 'ProdUnitName', label: '단위' },
  { key: 'ProdQty', label: '생산수량', num: true },
  { key: 'OKQty', label: '양품수량', num: true },
  { key: 'BadQty', label: '불량수량', num: true },
  // ★원본 SP의 별칭이 두 그룹 간에 교차되어 있다(probe osp_service_fees_contract.md §3):
  //   Price ← WR.StdUnitProdQty(수량) / Amt ← WR.StdUnitOKQty(수량) / Vat ← WR.StdUnitBadQty(수량)
  //   StdUnitProdQty ← AC.Price(단가) / StdUnitOKQty ← AC.Amt(금액) / StdUnitBadQty ← AC.VAT(부가세)
  // 실증: 단가 49,000 × 양품 3 = 금액 147,000. 원본 SP는 고치지 않고 라벨을 실제 내용에 맞춘다.
  { key: 'StdUnitProdQty', label: '단가', num: true },
  { key: 'StdUnitOKQty', label: '금액', num: true },
  { key: 'StdUnitBadQty', label: '부가세', num: true },
  { key: 'Price', label: '표준단위 생산수량', num: true },
  { key: 'Amt', label: '표준단위 양품수량', num: true },
  { key: 'Vat', label: '표준단위 불량수량', num: true },
  { key: 'WorkHour', label: '작업시간', num: true },
  { key: 'ProcHour', label: '공정시간', num: true },
  { key: 'WorkerQty', label: '작업인원', num: true },
  { key: 'DeptName', label: '부서' },
  { key: 'FactUnitName', label: '사업장' },
  { key: 'Remark', label: '비고' },
];

const LARGE_HINT = 10000;

export default function ScmOspServiceFeesPage() {
  const [filters, setFilters] = useState(() => ({
    ...defaultRange(), factUnit: '', deptName: '', goodItemNo: '', goodItemName: '', procName: '',
  }));
  const [rows, setRows] = useState(null);
  const [scope, setScope] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v !== ''));
      const r = await fetch(`/api/scm/osp-service-fees/list?${qs}`);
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
      <Head><title>외주용역비 전표 현황 — SCM</title></Head>
      <h1 className={styles.title}>
        외주용역비 전표 현황(SCM)
        {scope?.forced && <span className={styles.scopeBadge}>내 거래처 데이터만 표시</span>}
      </h1>
      <div className={styles.filters}>
        <div className={styles.field}><label>작업일자 From (YYYYMMDD)</label>
          <input className={styles.input} value={filters.dateFr} onChange={set('dateFr')} /></div>
        <div className={styles.field}><label>작업일자 To</label>
          <input className={styles.input} value={filters.dateTo} onChange={set('dateTo')} /></div>
        <div className={styles.field}><label>사업장</label>
          <input className={styles.input} value={filters.factUnit} onChange={set('factUnit')} /></div>
        <div className={styles.field}><label>품번</label>
          <input className={styles.input} value={filters.goodItemNo} onChange={set('goodItemNo')} /></div>
        <div className={styles.field}><label>품명</label>
          <input className={styles.input} value={filters.goodItemName} onChange={set('goodItemName')} /></div>
        <div className={styles.field}><label>공정</label>
          <input className={styles.input} value={filters.procName} onChange={set('procName')} /></div>
        <div className={styles.field}><label>부서</label>
          <input className={styles.input} value={filters.deptName} onChange={set('deptName')} /></div>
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
