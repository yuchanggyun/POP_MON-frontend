// /scm/orders — 수주조회(협력사) 웹 전환 (원화면 2000937, 조회부). 데이터는 fetch만.
// 확인처리(Confirm/Save)는 Phase 2 — 본 페이지는 읽기 전용.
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
  const fr = new Date(to.getTime() - 30 * 86400000); // 최근 30일 — 날짜는 서버 필수값
  return { dateFr: ymd(fr), dateTo: ymd(to) };
}

// 코드명(OrderCName/DelvStatusName)은 SP가 직접 내려준다 — 앱에서 리터럴 매핑하지 않는다(원본 충실).
const COLS = [
  { key: 'PONo', label: '발주번호' },
  { key: 'OrderCName', label: '발주구분' },
  { key: 'ItemNo', label: '품번' },
  { key: 'ItemName', label: '품명' },
  { key: 'Spec', label: '규격' },
  { key: 'Qty', label: '수주수량', num: true },
  { key: 'NextQty', label: '명세서수량', num: true },
  { key: 'DelvInQty', label: '납품수량', num: true },
  { key: 'LineInQty', label: '입고수량', num: true },
  { key: 'DelvQty', label: '납품잔량', num: true },
  { key: 'DelvStatusName', label: '진행상태' },
  { key: 'DelvDate', label: '납기일' },
  { key: 'DelayedDays', label: '경과일', num: true },
  { key: 'Price', label: '단가', num: true },
  { key: 'CurAmt', label: '금액', num: true },
  { key: 'TotCurAmt', label: '총액', num: true },
  { key: 'CustName', label: '거래처' },
  { key: 'DeptName', label: '구매부서' },
  { key: 'WHName', label: '창고' },
  { key: 'PODate', label: '발주일' },
  { key: 'Remark', label: '비고' },
];

// 발주구분/진행상태 코드·명칭 — .206 `_TDAUMinor`(CompanySeq=1) 실측값 그대로(2026-07-26).
// SP WHERE(L526~L531)가 이 코드로 리터럴 분기한다:
//   미지정/2000002005 → 발주상태·납품대기·납품완료만 / 2000002004 → 중지(IsStop=1) 건도 포함.
const ORDER_C = [['', '전체'], ['2000004001', '구매발주'], ['2000004002', '외주발주']];
const DELV_STATUS = [
  ['', '전체(진행)'], ['2000002001', '발주상태'], ['2000002002', '납품대기'],
  ['2000002003', '납품완료'], ['2000002004', '입고완료'], ['2000002005', '납품잔량'],
];

const LARGE_HINT = 10000; // 이 이상이면 조건을 좁히라는 안내만 — 절단하지 않는다(설계결정 2)

export default function ScmOrdersPage() {
  const [filters, setFilters] = useState(() => ({
    ...defaultRange(), itemNo: '', itemName: '', spec: '',
    deptName: '', whName: '', delvStatus: '', orderC: '', poNo: '',
  }));
  const [rows, setRows] = useState(null);
  const [scope, setScope] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v !== ''));
      const r = await fetch(`/api/scm/orders/list?${qs}`);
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
      <Head><title>수주조회(협력사) — SCM</title></Head>
      <h1 className={styles.title}>
        수주조회(협력사)
        {scope?.forced && <span className={styles.scopeBadge}>내 거래처 데이터만 표시</span>}
      </h1>
      <div className={styles.filters}>
        <div className={styles.field}><label>납기일 From (YYYYMMDD)</label>
          <input className={styles.input} value={filters.dateFr} onChange={set('dateFr')} /></div>
        <div className={styles.field}><label>납기일 To</label>
          <input className={styles.input} value={filters.dateTo} onChange={set('dateTo')} /></div>
        <div className={styles.field}><label>발주번호</label>
          <input className={styles.input} value={filters.poNo} onChange={set('poNo')} /></div>
        <div className={styles.field}><label>품번</label>
          <input className={styles.input} value={filters.itemNo} onChange={set('itemNo')} /></div>
        <div className={styles.field}><label>품명</label>
          <input className={styles.input} value={filters.itemName} onChange={set('itemName')} /></div>
        <div className={styles.field}><label>규격</label>
          <input className={styles.input} value={filters.spec} onChange={set('spec')} /></div>
        <div className={styles.field}><label>발주구분</label>
          <select className={styles.input} value={filters.orderC} onChange={set('orderC')}>
            {ORDER_C.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select></div>
        <div className={styles.field}><label>진행상태</label>
          <select className={styles.input} value={filters.delvStatus} onChange={set('delvStatus')}>
            {DELV_STATUS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select></div>
        <div className={styles.field}><label>구매부서</label>
          <input className={styles.input} value={filters.deptName} onChange={set('deptName')} /></div>
        <div className={styles.field}><label>창고</label>
          <input className={styles.input} value={filters.whName} onChange={set('whName')} /></div>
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
