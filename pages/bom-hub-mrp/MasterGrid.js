// SS1 MRP생성내역 — 원본 규칙: IsCfm='1' 행은 Remark readonly (R1), IsCfm 체크·Remark 편집 → MRP확정저장 대상
import styles from './BomHubMrp.module.css';
import { SS1_COLS, fmtQty, ymdDash, trimFlag } from '../../lib/mrpCodes.mjs';

export default function MasterGrid({ rows, activeKey, onRowClick, edits, onEdit, writeEnabled, loading, error }) {
  if (error && !rows) return <div className={styles.error}>{error}</div>;
  if (loading) return <div className={styles.loading}><span className={styles.spinner} />MRP생성내역 조회 중…</div>;
  if (!rows) return <div className={styles.empty}>조회조건을 지정하고 [조회]를 누르세요</div>;
  if (rows.length === 0) return <div className={styles.empty}>해당 조건의 MRP가 없습니다</div>;

  const cell = (r, col, edited) => {
    const confirmedOrig = trimFlag(r.IsCfm) === '1';
    if (col.key === 'IsCfm') {
      const cur = edited?.IsCfm ?? trimFlag(r.IsCfm);
      return (
        <td key={col.key} style={{ textAlign: 'center' }} className={edited?.IsCfm !== undefined ? styles.cellDirty : ''}>
          <input type="checkbox" checked={cur === '1'} disabled={!writeEnabled}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => onEdit(r.OrderSeq, { IsCfm: e.target.checked ? '1' : '0' })} />
        </td>
      );
    }
    if (col.key === 'Remark') {
      const cur = edited?.Remark ?? (r.Remark ?? '');
      // R1: 원본 확정 행은 Remark readonly (게이트 OFF도 readonly)
      if (!writeEnabled || confirmedOrig) return <td key={col.key}>{cur}</td>;
      return (
        <td key={col.key} className={`${styles.cellEdit} ${edited?.Remark !== undefined ? styles.cellDirty : ''}`}>
          <input type="text" value={cur} onClick={(e) => e.stopPropagation()}
            onChange={(e) => onEdit(r.OrderSeq, { Remark: e.target.value })} />
        </td>
      );
    }
    if (col.kind === 'flag') {
      return <td key={col.key} style={{ textAlign: 'center' }}>
        <span className={trimFlag(r[col.key]) === '1' ? styles.badgeOn : styles.badgeOff}>{trimFlag(r[col.key]) === '1' ? '●' : '○'}</span>
      </td>;
    }
    if (col.kind === 'num') return <td key={col.key} className={styles.num}>{fmtQty(r[col.key])}</td>;
    if (col.kind === 'ymd') return <td key={col.key}>{ymdDash(r[col.key])}</td>;
    return <td key={col.key}>{r[col.key]}</td>;
  };

  return (
    <table className={styles.grid}>
      <thead><tr>{SS1_COLS.map((c) => <th key={c.key} style={{ minWidth: c.width }}>{c.label}</th>)}</tr></thead>
      <tbody>
        {rows.map((r) => {
          const edited = edits.get(r.OrderSeq);
          const confirmed = trimFlag(r.IsCfm) === '1';
          return (
            <tr key={r.OrderSeq}
              className={`${styles.rowClickable} ${activeKey === r.OrderSeq ? styles.rowActive : ''} ${confirmed ? styles.rowConfirmed : ''}`}
              onClick={() => onRowClick(r)}>
              {SS1_COLS.map((c) => cell(r, c, edited))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
