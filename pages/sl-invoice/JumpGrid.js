// 점프 수신 그리드 — BOMHub에서 넘어온 BOM 행을 거래명세서 라인(JUMP_GRID_COLS)으로 프리로드 표시.
// 쓰기 게이트 ON(writeEnabled)일 때만 editable:true 컬럼을 인라인 편집셀로 렌더(pu-poreq JumpGrid 패턴 미러).
// 게이트 OFF면 전 컬럼 읽기 전용(편집셀 null) — 게이트 OFF 3중 무반응의 한 축이다.
// visibleCols는 전체 컬럼 고정 — ColumnPicker는 미도입(YAGNI).
import styles from './SlInvoice.module.css';
import { JUMP_GRID_COLS, UM_ETC_OUT_KIND_OPTIONS } from '../../lib/slInvoiceCodes.mjs';

// 코드도움(드롭다운) 컬럼 — 데스크톱 2002821 시트 CellType=2(코드도움) 재현. key → 옵션목록.
// slInvoiceCodes §4.1: UMEtcOutKind는 점프 SP 미방출 + NOT NULL·센티널 0 → UI가 유일 공급원이라
// 반드시 화면에 보이는 위젯으로 값을 드러낸다(조용한 기본값 금지).
const CODE_HELP_OPTIONS = { UMEtcOutKind: UM_ETC_OUT_KIND_OPTIONS };

// 값 표시 — null/undefined는 빈칸. 표시 목적이라 원값을 문자열화.
// 배열은 조회 SP 중복 SELECT 산물(§6.1 `Spec` 2회 방출)이라 마지막 스칼라로 접는다.
function fmt(v) {
  if (Array.isArray(v)) v = v[v.length - 1];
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
    const opts = CODE_HELP_OPTIONS[col.key];
    if (opts) {
      // 코드도움 셀 — 목록 밖 값(레거시/타화면 유입 코드)이 실려도 조용히 다른 값으로 튀지 않도록
      // 원값을 보존하는 임시 옵션을 덧붙인다(select value 미매칭 시 브라우저가 첫 옵션으로 표시하는 함정 방지).
      // ★ 센티널 0(미지정) / 빈값은 "(미지정)"으로 렌더 — §4 UM_ETC_OUT_KIND_DEFAULT=0은 OPTIONS 멤버가 아니다.
      const inList = opts.some((o) => String(o.value) === String(cur));
      const isUnset = cur === '' || Number(cur) === 0;
      return (
        <td key={col.key} className={`${styles.cellEdit} ${dirty ? styles.cellDirty : ''}`}>
          <select value={String(cur)} onChange={(e) => onEdit(rowIdx, col.key, e.target.value)}>
            {!inList && <option value={String(cur)}>{isUnset ? '(미지정)' : `${cur} (목록 외)`}</option>}
            {opts.map((o) => <option key={o.value} value={String(o.value)}>{o.label} ({o.value})</option>)}
          </select>
        </td>
      );
    }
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
