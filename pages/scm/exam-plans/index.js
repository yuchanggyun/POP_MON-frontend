// /scm/exam-plans — 출장검사계획등록현황 웹 전환 (원화면 2002641). 데이터는 fetch만.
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

// 출력 15컬럼 (.206 원문 L40~L54 순서 그대로).
// ★Seq/ExamSeq/ExamSerl 은 **순번 코드**다 — 숫자지만 천단위 구분자를 넣지 않는다
//   (명세서순번에서 같은 실수를 한 뒤 도입한 규칙).
const COLS = [
  { key: 'ResDate', label: '검사예정일' },
  { key: 'ReqDate', label: '검사요청일' },
  { key: 'CustName', label: '거래처' },
  { key: 'PONo', label: '발주번호' },
  { key: 'ItemNo', label: '품번' },
  { key: 'ItemName', label: '품명' },
  { key: 'Spec', label: '규격' },
  { key: 'ExamNote', label: '검사내용' },
  { key: 'Remark', label: '비고' },
  { key: 'CheckB', label: '검사완료', bool: true },
  { key: 'Seq', label: '수주순번' },
  { key: 'ExamSeq', label: '검사순번' },
  { key: 'ExamSerl', label: '검사내부순번' },
  { key: 'ItemSeq', label: '품목코드' },
  { key: 'CustSeq', label: '거래처코드' },
];

const LARGE_HINT = 10000;

export default function ScmExamPlansPage() {
  const [filters, setFilters] = useState(() => ({ ...defaultRange(), itemNo: '', itemName: '' }));
  const [rows, setRows] = useState(null);
  const [scope, setScope] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v !== ''));
      const r = await fetch(`/api/scm/exam-plans/list?${qs}`);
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
      <Head><title>출장검사계획등록현황 — SCM</title></Head>
      <h1 className={styles.title}>
        출장검사계획등록현황
        {scope?.forced && <span className={styles.scopeBadge}>내 거래처 데이터만 표시</span>}
      </h1>
      <div className={styles.filters}>
        <div className={styles.field}><label>검사예정일 From (YYYYMMDD)</label>
          <input className={styles.input} value={filters.dateFr} onChange={set('dateFr')} /></div>
        <div className={styles.field}><label>검사예정일 To</label>
          <input className={styles.input} value={filters.dateTo} onChange={set('dateTo')} /></div>
        <div className={styles.field}><label>품번</label>
          <input className={styles.input} value={filters.itemNo} onChange={set('itemNo')} maxLength={80} /></div>
        <div className={styles.field}><label>품명</label>
          <input className={styles.input} value={filters.itemName} onChange={set('itemName')} maxLength={80} /></div>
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
                  <tr key={`${r.ExamSeq}-${r.ExamSerl}-${i}`}>
                    {COLS.map((c) => (
                      <td key={c.key}>
                        {c.bool ? (Number(r[c.key]) === 1 ? '완료' : '') : String(r[c.key] ?? '')}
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
