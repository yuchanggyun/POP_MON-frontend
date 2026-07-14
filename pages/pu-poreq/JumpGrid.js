// 점프 수신 그리드 — BOMHub에서 넘어온 BOM 행을 구매요청 라인(JUMP_GRID_COLS 72열)으로 프리로드 표시.
// 쓰기 게이트 ON(writeEnabled)일 때만 editable:true 컬럼을 인라인 편집셀로 렌더(buyreq BomGrid editableCell 패턴).
// 게이트 OFF면 전 컬럼 읽기 전용(편집셀 null). visibleCols는 전체 컬럼 고정 — ColumnPicker는 YAGNI로 미도입.
import styles from './PuPoReq.module.css';
import { JUMP_GRID_COLS } from '../../lib/puPoReqCodes.mjs';

// 값 표시 — null/undefined는 빈칸. 표시 목적이라 원값을 문자열화.
function fmt(v) {
  if (v === null || v === undefined) return '';
  return String(v);
}

export default function JumpGrid({ rows, meta, loading, error, writeEnabled = false, itemEdits, onEdit }) {
  if (error) return <div className={styles.error}>{error}</div>;
  if (loading) return <div className={styles.loading}><span className={styles.spinner} /> 점프 데이터 조회 중…</div>;
  if (!rows) return <div className={styles.empty}>점프 수신 데이터를 불러오는 중입니다…</div>;
  if (rows.length === 0) {
    return <div className={styles.empty}>점프 수신 행이 없습니다 (선택 행이 조회 결과에 없음)</div>;
  }

  const elapsed = meta && Number.isFinite(meta.elapsedMs) ? Math.round(meta.elapsedMs / 100) / 10 : null;
  const canEdit = writeEnabled && typeof onEdit === 'function';

  // 편집 셀 — writeEnabled + editable 컬럼일 때만. 편집값은 itemEdits(키=행 인덱스)에 수집.
  // !canEdit면 null 반환 → 호출부가 읽기 셀로 폴백(게이트 OFF 무편집 보장).
  const editableCell = (r, col, rowIdx) => {
    if (!canEdit || !col.editable) return null;
    const edited = itemEdits?.get(rowIdx);
    const dirty = edited && edited[col.key] !== undefined;
    const cur = dirty ? edited[col.key] : (r[col.key] ?? '');
    const type = col.align === 'right' ? 'number' : 'text';
    return (
      <td key={col.key} className={`${styles.cellEdit} ${dirty ? styles.cellDirty : ''}`}>
        <input type={type} value={cur} onChange={(e) => onEdit(rowIdx, col.key, e.target.value)} />
      </td>
    );
  };

  return (
    <div className={styles.gridArea}>
      <div className={styles.metaLine}>
        총 {rows.length.toLocaleString()}행
        {elapsed !== null ? ` · 조회 ${elapsed}s` : ''}
        <span className={styles.readonlyNote}>
          {canEdit ? ' · 편집 가능 (editable 컬럼)' : ' · 조회 전용 (쓰기 게이트 OFF)'}
        </span>
      </div>
      <div className={styles.gridWrap}>
        <table className={styles.grid}>
          <thead>
            <tr>{JUMP_GRID_COLS.map((c) => <th key={c.key}>{c.label}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {JUMP_GRID_COLS.map((c) => {
                  const edit = editableCell(r, c, i);
                  if (edit) return edit;
                  return <td key={c.key} className={c.align === 'right' ? styles.num : ''}>{fmt(r[c.key])}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
