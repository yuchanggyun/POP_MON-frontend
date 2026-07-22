// TARGET_COLS·판정은 순수 모듈에서 import — 서버 모듈(slPartsAuto.mjs) import 금지(mssql 번들 유입)
import { TARGET_COLS, groupOrders } from '../../lib/slPartsAutoCodes.mjs';
import { fmtQty, ymdDash } from '../../lib/mrpCodes.mjs';
import styles from './SlPartsAuto.module.css';

const BADGE_CLASS = {
  ok: styles.badgeOk,
  short: styles.badgeShort,
  notStockManaged: styles.badgeNotStockManaged,
  noWarehouse: styles.badgeNoWarehouse,
};

const ORDER_BADGE_CLASS = {
  target: styles.badgeOk,
  short: styles.badgeShort,
  mixedWh: styles.badgeMixedWh,
  otherWh: styles.badgeOtherWh,
  hasNonStockLine: styles.badgeNotStockManaged,
  hasDeliveryReq: styles.badgeHasDeliveryReq,
};

// 수주 헤더에 이미 표시되는 컬럼은 라인행에서 비운다
const ORDER_LEVEL_KEYS = new Set(['orderNo', 'orderDate', 'custName']);

export default function TargetGrid({ rows, loading, error, selected, onToggle }) {
  if (error) return <div className={styles.error}>{error}</div>;
  if (loading) return <div className={styles.loading}>조회 중…</div>;
  if (!rows) return <div className={styles.empty}>조회 버튼을 눌러 대상을 불러오세요.</div>;
  if (rows.length === 0) {
    return <div className={styles.empty}>해당 기간에 미출고 잔량이 있는 승인완료 부품수주가 없습니다.</div>;
  }

  const orders = groupOrders(rows);

  return (
    <table className={styles.grid}>
      <thead>
        <tr>
          <th />
          {TARGET_COLS.map((c) => <th key={c.key}>{c.label}</th>)}
        </tr>
      </thead>
      <tbody>
        {orders.map((o) => (
          [
            <tr key={`o-${o.orderSeq}`} className={styles.orderRow}>
              <td>
                <input
                  type="checkbox"
                  disabled={!o.selectable}
                  checked={selected.has(o.orderSeq)}
                  onChange={() => onToggle(o.orderSeq)}
                  title={o.selectable ? '' : o.label}
                />
              </td>
              <td>{o.orderNo}</td>
              <td>{ymdDash(o.orderDate)}</td>
              <td>{o.custName}</td>
              {/* 총 열수 = 체크박스 1 + TARGET_COLS 10 = 11. 앞에 4셀(체크·수주No·일자·거래처) → colSpan 7 */}
              <td colSpan={TARGET_COLS.length - 3} className={styles.orderBadgeCell}>
                <span className={ORDER_BADGE_CLASS[o.badge]}>{o.label}</span>
                <span className={styles.lineCnt}> · {o.lines.length}라인</span>
              </td>
            </tr>,
            ...o.lines.map((r) => (
              <tr
                key={`${r.orderSeq}-${r.orderSerl}`}
                className={r.selectable ? styles.lineRow : `${styles.lineRow} ${styles.rowBlocked}`}
              >
                <td />
                {TARGET_COLS.map((c) => (
                  <td key={c.key} className={c.kind === 'num' ? styles.num : undefined}>
                    {ORDER_LEVEL_KEYS.has(c.key) ? ''
                      : c.key === 'badgeLabel'
                        ? <span className={BADGE_CLASS[r.badge]}>{r.badgeLabel}</span>
                        : c.kind === 'num' ? fmtQty(r[c.key])
                        : c.kind === 'ymd' ? ymdDash(r[c.key])
                        : r[c.key]}
                  </td>
                ))}
              </tr>
            )),
          ]
        ))}
      </tbody>
    </table>
  );
}
