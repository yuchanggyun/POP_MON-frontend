// 제품/수주정보(SS1) 다중선택 그리드 — PRODUCT_COLS + 선두 선택 체크박스 열 + 전체선택 헤더.
// 조회 전용이던 Task 6에 orderInfoSave(U) 편집 셀 추가: writeEnabled일 때 자주 편집되는 수주 필드를 인라인 편집.
// 편집값은 orderEdits(키 OrderInfoSeq)에 수집. 입력 클릭은 stopPropagation으로 행 선택 토글과 분리.
import styles from './BomHubBuyReq.module.css';
import { PRODUCT_COLS } from '../../lib/bomHubBuyReqCodes.mjs';

const DATE_KEYS = new Set(['SpecDate', 'TargetDvDate', 'DvDate']);
// orderInfoSave(§4.3) U 경로 편집 대상 — PRODUCT_COLS에 표시된 필드 중 write.ts 화이트리스트에 있는 것.
const DATE_EDIT = new Set(['SpecDate', 'TargetDvDate', 'DvDate']);
const NUM_EDIT = new Set(['Qty']);
const TEXT_EDIT = new Set(['SerialNo']);

/** ISO 날짜 문자열(SP datetime → API JSON 직렬화)을 YYYY-MM-DD로. 그 외는 값 그대로. */
function fmtCell(col, v) {
  if (v === null || v === undefined || v === '') return '';
  if (DATE_KEYS.has(col.key) && typeof v === 'string') {
    const m = v.match(/^\d{4}-\d{2}-\d{2}/);
    if (m) return m[0];
  }
  return String(v);
}

export default function ProductGrid({ orders, selectedIds, onToggle, onToggleAll, writeEnabled = false, orderEdits, onOrderEdit }) {
  const allChecked = orders.length > 0 && orders.every((o) => selectedIds.has(o.OrderInfoSeq));

  // 편집 셀 렌더 — writeEnabled + 편집대상 컬럼일 때만. null이면 호출부가 읽기 셀로 폴백.
  const editableCell = (o, col) => {
    if (!writeEnabled || !onOrderEdit) return null;
    const isDate = DATE_EDIT.has(col.key);
    const isNum = NUM_EDIT.has(col.key);
    const isText = TEXT_EDIT.has(col.key);
    if (!isDate && !isNum && !isText) return null;
    const edited = orderEdits?.get(o.OrderInfoSeq);
    const dirty = edited && edited[col.key] !== undefined;
    const cur = edited?.[col.key] ?? fmtCell(col, o[col.key]);
    const type = isDate ? 'date' : isNum ? 'number' : 'text';
    return (
      <td key={col.key} className={`${styles.cellEdit} ${dirty ? styles.cellDirty : ''}`}>
        <input type={type} {...(isNum ? { min: '0', step: 'any' } : {})} value={cur}
               onClick={(e) => e.stopPropagation()}
               onChange={(e) => onOrderEdit(o.OrderInfoSeq, { [col.key]: e.target.value })} />
      </td>
    );
  };

  return (
    <div className={styles.productPane}>
      <div className={styles.productHeader}>
        <span>제품/수주정보 (다중선택)</span>
        <span className={styles.productBadge}>{selectedIds.size} / {orders.length} 선택</span>
      </div>
      <div className={styles.productList}>
        <table className={styles.grid}>
          <thead>
            <tr>
              <th className={styles.checkCol}>
                <input type="checkbox" checked={allChecked}
                       onChange={(e) => onToggleAll(e.target.checked)}
                       disabled={orders.length === 0} title="전체선택" />
              </th>
              {PRODUCT_COLS.map((c) => <th key={c.key}>{c.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => {
              const checked = selectedIds.has(o.OrderInfoSeq);
              return (
                <tr key={o.OrderInfoSeq} className={checked ? styles.rowSelected : ''}
                    onClick={() => onToggle(o.OrderInfoSeq)} style={{ cursor: 'pointer' }}>
                  <td className={styles.checkCol}>
                    <input type="checkbox" checked={checked} readOnly tabIndex={-1} />
                  </td>
                  {PRODUCT_COLS.map((c) => editableCell(o, c) || (
                    <td key={c.key}>{fmtCell(c, o[c.key])}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
