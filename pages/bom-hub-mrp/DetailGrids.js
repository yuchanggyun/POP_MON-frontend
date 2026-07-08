// SS4 구매계획일자별 집계 상세 + SS5 자재집계 상세내역 — 조회 전용 (M15 휴면 → PODate 편집 미제공)
import styles from './BomHubMrp.module.css';
import { SS4_COLS, SS5_COLS, fmtQty, ymdDash } from '../../lib/mrpCodes.mjs';

function Grid({ cols, rows, emptyMsg }) {
  if (!rows || rows.length === 0) return <div className={styles.empty}>{emptyMsg}</div>;
  return (
    <table className={styles.grid}>
      <thead><tr>{cols.map((c) => <th key={c.key} style={{ minWidth: c.width }}>{c.label}</th>)}</tr></thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {cols.map((c) => {
              if (c.kind === 'num') return <td key={c.key} className={styles.num}>{fmtQty(r[c.key])}</td>;
              if (c.kind === 'ymd') return <td key={c.key}>{ymdDash(r[c.key])}</td>;
              return <td key={c.key}>{r[c.key]}</td>;
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function DetailGrids({ poDates, details }) {
  return (
    <div className={styles.bottomPanes}>
      <div className={styles.pane}>
        <div className={styles.paneTitle}>구매계획일자별 집계 상세내역{poDates.length ? ` (${poDates.length})` : ''}</div>
        <div className={styles.paneBody}><Grid cols={SS4_COLS} rows={poDates} emptyMsg="자재를 선택하세요" /></div>
      </div>
      <div className={styles.pane}>
        <div className={styles.paneTitle}>자재집계 상세내역{details.length ? ` (${details.length})` : ''}</div>
        <div className={styles.paneBody}><Grid cols={SS5_COLS} rows={details} emptyMsg="자재를 선택하세요" /></div>
      </div>
    </div>
  );
}
