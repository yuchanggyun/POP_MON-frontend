// /scm/osp-orders — 외주발주조회(SCM) 웹 전환 (원화면 2000080). 데이터는 fetch만.
import { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import styles from '../Scm.module.css';

// work-report(실적등록) 점프 계약 키 — 단일 선택이라 keys는 항상 1건.
// 값 shape: { keys: [{ workOrderSeq, workOrderSerl }], savedAt } — work-report/index.js parseJumpKeys와 대응.
const JUMP_WORK_REPORT_KEY = 'scm.ospOrders.jump.workReport';

function ymd(d) {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}${mm}${dd}`;
}
function defaultRange() {
  const to = new Date();
  const fr = new Date(to.getTime() - 30 * 86400000); // 최근 30일
  return { dateFr: ymd(fr), dateTo: ymd(to) };
}

// 컬럼 키는 SP 실출력 확인 후 확정(Step 6) — 초기값은 입력계약 기반 후보
const COLS = [
  { key: 'WorkOrderNo', label: '작업지시번호' },
  { key: 'WorkOrderDate', label: '지시일' },
  { key: 'GoodItemNo', label: '품번' },
  { key: 'GoodItemName', label: '품명' },
  { key: 'ProcName', label: '공정' },
  { key: 'IsConfirm', label: '확정' },
  { key: 'CustSeq', label: '거래처', num: true },
];

export default function ScmOspOrdersPage() {
  const [filters, setFilters] = useState(() => ({ ...defaultRange(), progStatus: '', factUnit: '', goodItemNo: '', goodItemName: '', workOrderNo: '' }));
  const [rows, setRows] = useState(null);
  const [scope, setScope] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selectedIdx, setSelectedIdx] = useState(null); // 실적등록 점프용 단일 선택 행 인덱스
  const router = useRouter();

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v !== ''));
      const r = await fetch(`/api/scm/osp-orders/list?${qs}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      setRows(j.rows); setScope(j.scope); setSelectedIdx(null); // 재조회 시 이전 선택 무효화
    } catch (e) {
      setError(e.message); setRows(null);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }));

  // 선택 행의 키를 계약 payload로 저장하고 실적등록 페이지로 점프.
  const jumpToWorkReport = () => {
    if (selectedIdx === null || !rows || !rows[selectedIdx]) return;
    const row = rows[selectedIdx];
    const payload = {
      keys: [{ workOrderSeq: row.WorkOrderSeq, workOrderSerl: row.WorkOrderSerl }],
      savedAt: Date.now(),
    };
    try { sessionStorage.setItem(JUMP_WORK_REPORT_KEY, JSON.stringify(payload)); } catch { /* ignore */ }
    router.push('/scm/work-report');
  };

  return (
    <div className={styles.page}>
      <Head><title>외주발주조회 — SCM</title></Head>
      <h1 className={styles.title}>
        외주발주조회(SCM)
        {scope?.forced && <span className={styles.scopeBadge}>내 거래처 데이터만 표시</span>}
      </h1>
      <div className={styles.filters}>
        <div className={styles.field}><label>지시일 From (YYYYMMDD)</label>
          <input className={styles.input} value={filters.dateFr} onChange={set('dateFr')} /></div>
        <div className={styles.field}><label>지시일 To</label>
          <input className={styles.input} value={filters.dateTo} onChange={set('dateTo')} /></div>
        <div className={styles.field}><label>진행상태</label>
          <input className={styles.input} value={filters.progStatus} onChange={set('progStatus')} /></div>
        <div className={styles.field}><label>사업장</label>
          <input className={styles.input} value={filters.factUnit} onChange={set('factUnit')} /></div>
        <div className={styles.field}><label>품번</label>
          <input className={styles.input} value={filters.goodItemNo} onChange={set('goodItemNo')} /></div>
        <div className={styles.field}><label>품명</label>
          <input className={styles.input} value={filters.goodItemName} onChange={set('goodItemName')} /></div>
        <div className={styles.field}><label>작업지시번호</label>
          <input className={styles.input} value={filters.workOrderNo} onChange={set('workOrderNo')} /></div>
        <button className={styles.btn} onClick={load} disabled={loading}>{loading ? '조회 중…' : '조회'}</button>
        <button className={styles.btn} onClick={jumpToWorkReport} disabled={selectedIdx === null}>실적등록</button>
      </div>
      {error && <div className={styles.error}>{error}</div>}
      {rows && (
        <>
          <div className={styles.count}>{rows.length.toLocaleString()}건</div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr><th className={styles.radioCol}></th>{COLS.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td className={styles.radioCol}>
                      <input type="radio" name="ospOrderSelect" checked={selectedIdx === i} onChange={() => setSelectedIdx(i)} />
                    </td>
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
