// EbomModal — GetEbom(evdm_SPDSummarizedEBOMQuery_WEB) 요약 팝업. ItemGrid의 [EBOM 요약] 버튼이
// 대상(item row + 조회 컨텍스트)을 넘기면 여기서 GET /api/bom-hub-mgmt/ebom을 호출한다. READ-ONLY.
import { useEffect, useRef, useState } from 'react';
import styles from './BomHubMgmt.module.css';

export default function EbomModal({ target, onClose }) {
  const [rows, setRows] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  // 드릴 요청 시퀀스 토큰(index.js와 동일 정본 패턴, bom-hub-mrp/index.js:40) — 행 A를 열고 응답 전에
  // 행 B로 바꿔 다시 열면(target 재변경) 늦게 도착한 A 응답이 B의 모달 내용을 덮어쓰지 못하게 한다.
  const reqSeq = useRef(0);

  useEffect(() => {
    if (!target) { setRows(null); setError(null); return; }
    const seq = ++reqSeq.current;
    setLoading(true); setError(null); setRows(null);
    const q = new URLSearchParams(
      Object.fromEntries(Object.entries(target).map(([k, v]) => [k, String(v ?? '')])),
    );
    fetch(`/api/bom-hub-mgmt/ebom?${q}`)
      .then((r) => r.json())
      .then((j) => {
        if (seq !== reqSeq.current) return; // 뒤늦은 이전 응답 폐기
        if (j.ok) setRows(j.data.rows); else setError(j.error);
      })
      .catch(() => { if (seq === reqSeq.current) setError('EBOM 조회 실패'); })
      .finally(() => { if (seq === reqSeq.current) setLoading(false); });
  }, [target]);

  if (!target) return null;
  const cols = rows && rows.length > 0 ? Object.keys(rows[0]) : [];

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={styles.modalBox} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <div className={styles.modalTitle}>EBOM 요약 — {target.itemNo}</div>
          <button onClick={onClose}>✕</button>
        </div>
        <div className={styles.modalBody}>
          {loading && <div className={styles.loading}><span className={styles.spinner} />조회 중…</div>}
          {error && <div className={styles.error}>{error}</div>}
          {!loading && !error && rows && rows.length === 0 && <div className={styles.empty}>EBOM 내역이 없습니다</div>}
          {!loading && !error && rows && rows.length > 0 && (
            <table className={styles.grid}>
              <thead><tr>{cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>{cols.map((c) => <td key={c}>{String(r[c] ?? '')}</td>)}</tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
