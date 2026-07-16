// TARGET_COLS는 순수 모듈 slPartsAutoCodes.mjs에서 import한다.
// 서버 전용 slPartsAuto.mjs를 import하면 mssql이 클라이언트 번들에 끌려온다.
import { TARGET_COLS } from '../../lib/slPartsAutoCodes.mjs';
// 형제 그리드(MasterGrid/ItemGrid/DetailGrids/StockModal/SimResultGrid)와 동일하게
// 순수 포맷 헬퍼를 mrpCodes.mjs에서 재사용한다 — 로컬 재정의 금지(2026-07-16 최종 리뷰 수정 4).
import { fmtQty, ymdDash } from '../../lib/mrpCodes.mjs';
import styles from './SlPartsAuto.module.css';

const BADGE_CLASS = {
  ok: styles.badgeOk,
  short: styles.badgeShort,
  notStockManaged: styles.badgeNotStockManaged,
  noWarehouse: styles.badgeNoWarehouse,
};

export default function TargetGrid({ rows, loading, error }) {
  if (error) return <div className={styles.error}>{error}</div>;
  if (loading) return <div className={styles.loading}>조회 중…</div>;
  if (!rows) return <div className={styles.empty}>조회 버튼을 눌러 대상을 불러오세요.</div>;
  if (rows.length === 0) {
    return <div className={styles.empty}>해당 기간에 미출고 잔량이 있는 승인완료 부품수주가 없습니다.</div>;
  }

  return (
    <table className={styles.grid}>
      <thead>
        <tr>
          <th />
          {TARGET_COLS.map((c) => <th key={c.key}>{c.label}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr
            key={`${r.orderSeq}-${r.orderSerl}`}
            className={r.selectable ? undefined : styles.rowBlocked}
          >
            <td>
              <input
                type="checkbox"
                disabled={!r.selectable}
                title={r.selectable ? '' : r.badgeLabel}
                readOnly
              />
            </td>
            {TARGET_COLS.map((c) => (
              <td key={c.key} className={c.kind === 'num' ? styles.num : undefined}>
                {c.key === 'badgeLabel'
                  ? <span className={BADGE_CLASS[r.badge]}>{r.badgeLabel}</span>
                  : c.kind === 'num' ? fmtQty(r[c.key])
                  : c.kind === 'ymd' ? ymdDash(r[c.key])
                  : r[c.key]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
