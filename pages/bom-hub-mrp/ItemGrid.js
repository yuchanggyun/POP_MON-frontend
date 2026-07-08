// SS3 자재집계내역 — 33컬럼 가로 스크롤. 편집: FixQty·IsCfm(행별 발주권고량 확정) — 원본 R3/R5.
// editable=false(게이트 OFF 또는 마스터 확정)면 전 셀 readonly. StkQty 더블클릭 → 창고재고 팝업 (원본 M22).
import styles from './BomHubMrp.module.css';
import { SS3_COLS, fmtQty, trimFlag } from '../../lib/mrpCodes.mjs';

export default function ItemGrid({ rows, activeKey, onRowClick, edits, onEdit, checks, onChecks, editable, loading, onWhStock }) {
  if (loading) return <div className={styles.loading}><span className={styles.spinner} />자재집계 조회 중… (재고계산 포함, 수 초)</div>;
  if (!rows) return <div className={styles.empty}>좌측에서 MRP를 선택하세요</div>;
  if (rows.length === 0) return <div className={styles.empty}>자재집계 내역이 없습니다</div>;

  const toggleCheck = (serl) => {
    const n = new Set(checks);
    if (n.has(serl)) n.delete(serl); else n.add(serl);
    onChecks(n);
  };

  const cell = (r, col, edited) => {
    if (col.key === 'FixQty' && editable) {
      const cur = edited?.FixQty ?? r.FixQty ?? '';
      return (
        <td key={col.key} className={`${styles.cellEdit} ${edited?.FixQty !== undefined ? styles.cellDirty : ''}`}>
          <input type="number" min="0" step="any" value={cur} onClick={(e) => e.stopPropagation()}
            onChange={(e) => onEdit(r.OrderSerl, { FixQty: e.target.value })} />
        </td>
      );
    }
    if (col.key === 'IsCfm') {
      const cur = edited?.IsCfm ?? trimFlag(r.IsCfm);
      if (!editable) {
        return (
          <td key={col.key} style={{ textAlign: 'center' }}>
            <span className={cur === '1' ? styles.badgeOn : styles.badgeOff}>{cur === '1' ? '●' : '○'}</span>
          </td>
        );
      }
      return (
        <td key={col.key} style={{ textAlign: 'center' }} className={edited?.IsCfm !== undefined ? styles.cellDirty : ''}>
          <input type="checkbox" checked={cur === '1'} disabled={!editable}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => onEdit(r.OrderSerl, { IsCfm: e.target.checked ? '1' : '0' })} />
        </td>
      );
    }
    if (col.key === 'StkQty') {
      return (
        <td key={col.key} className={styles.num} title="더블클릭: 창고별 재고"
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => { e.stopPropagation(); onWhStock(r.ItemNo); }}>
          {fmtQty(r.StkQty)}
        </td>
      );
    }
    if (col.kind === 'flag') {
      return <td key={col.key} style={{ textAlign: 'center' }}>
        <span className={trimFlag(r[col.key]) === '1' ? styles.badgeOn : styles.badgeOff}>{trimFlag(r[col.key]) === '1' ? '●' : '○'}</span>
      </td>;
    }
    if (col.kind === 'num' || col.kind === 'edit-num') return <td key={col.key} className={styles.num}>{fmtQty(r[col.key])}</td>;
    return <td key={col.key}>{r[col.key]}</td>;
  };

  return (
    <table className={styles.grid}>
      <thead>
        <tr>
          <th title="자재집계삭제 대상 선택">✔</th>
          {SS3_COLS.map((c) => <th key={c.key} style={{ minWidth: c.width }}>{c.label}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.OrderSerl}
            className={`${styles.rowClickable} ${activeKey === r.OrderSerl ? styles.rowActive : ''}`}
            onClick={() => onRowClick(r)}>
            <td style={{ textAlign: 'center' }}>
              <input type="checkbox" checked={checks.has(r.OrderSerl)} disabled={!editable}
                onClick={(e) => e.stopPropagation()} onChange={() => toggleCheck(r.OrderSerl)} />
            </td>
            {SS3_COLS.map((c) => cell(r, c, edits.get(r.OrderSerl)))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
