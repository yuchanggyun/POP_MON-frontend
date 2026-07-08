// 제품/수주정보(SS1) 다중선택 그리드 — PRODUCT_COLS + 선두 선택 체크박스 열 + 전체선택 헤더. 조회 전용.
// /bom-hub의 orderList(단일선택)와 달리 체크박스 다중선택(Set<OrderInfoSeq>). 순수 상수만 import.
import styles from './BomHubBuyReq.module.css';
import { PRODUCT_COLS } from '../../lib/bomHubBuyReqCodes.mjs';

const DATE_KEYS = new Set(['SpecDate', 'TargetDvDate', 'DvDate']);

/** ISO 날짜 문자열(SP datetime → API JSON 직렬화)을 YYYY-MM-DD로. 그 외는 값 그대로. */
function fmtCell(col, v) {
  if (v === null || v === undefined || v === '') return '';
  if (DATE_KEYS.has(col.key) && typeof v === 'string') {
    const m = v.match(/^\d{4}-\d{2}-\d{2}/);
    if (m) return m[0];
  }
  return String(v);
}

export default function ProductGrid({ orders, selectedIds, onToggle, onToggleAll }) {
  const allChecked = orders.length > 0 && orders.every((o) => selectedIds.has(o.OrderInfoSeq));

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
                  {PRODUCT_COLS.map((c) => (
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
