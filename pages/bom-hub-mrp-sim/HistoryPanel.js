// 시뮬 이력 목록 패널 — 행 클릭=스냅샷 로드, 삭제 버튼. 표시 전용.
import styles from './BomHubMrpSim.module.css';

const fmtDt = (v) => { const d = new Date(v); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

export default function HistoryPanel({ items, loading, error, onLoad, onDelete }) {
  if (error) return <div className={styles.error}>{error}</div>;
  if (loading) return <div className={styles.loading}><span className={styles.spinner} />이력 조회 중…</div>;
  if (!items || items.length === 0) return <div className={styles.empty}>저장된 시뮬 이력이 없습니다</div>;
  return (
    <table className={styles.grid}>
      <thead><tr>
        <th>#</th><th>실행시각</th><th>사양구조</th><th className={styles.num}>호기</th>
        <th className={styles.num}>자재</th><th className={styles.num}>발주필요</th>
        <th>상태</th><th>메모</th><th></th>
      </tr></thead>
      <tbody>
        {items.map((h) => (
          <tr key={h.SimLogSeq} className={styles.histRow} onClick={() => onLoad(h.SimLogSeq)}>
            <td>{h.SimLogSeq}</td><td>{fmtDt(h.RunDate)}</td>
            <td>{h.SpecName ?? h.SpecSeq}{h.CalcMode ? <span className={styles.badgeMode}>{h.CalcMode === '2' ? '진행반영' : '총소요'}</span> : null}</td>
            <td className={styles.num}>{h.OrderCount}</td>
            <td className={styles.num}>{h.MaterialCount}</td>
            <td className={styles.num}>{h.PoNeedCount}</td>
            <td>{h.Archived === '1' ? <span className={styles.badgeKeep}>보관</span> : <span className={styles.badgeTemp}>임시</span>}</td>
            <td>{h.Memo}</td>
            <td><button className={styles.smallBtn} onClick={(e) => { e.stopPropagation(); onDelete(h.SimLogSeq); }}>삭제</button></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
