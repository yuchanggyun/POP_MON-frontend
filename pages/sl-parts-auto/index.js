import { useState } from 'react';
import Filters from './Filters';
import TargetGrid from './TargetGrid';
import { groupOrders } from '../../lib/slPartsAutoCodes.mjs';
import styles from './SlPartsAuto.module.css';

export default function SlPartsAutoPage() {
  const [months, setMonths] = useState(12);
  const [rows, setRows] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [meta, setMeta] = useState(null);
  const [selected, setSelected] = useState(() => new Set());

  async function handleQuery() {
    setLoading(true);
    setError('');
    setSelected(new Set());   // 재조회 = 선택 초기화 (스냅샷 불일치 방지)
    try {
      const res = await fetch(`/api/sl-parts-auto/targets?months=${months}`);
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || '조회 실패');
      setRows(json.data.rows);
      setMeta(json.meta);
    } catch (e) {
      setError(e.message);
      setRows(null);
    } finally {
      setLoading(false);
    }
  }

  function handleToggle(orderSeq) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(orderSeq)) next.delete(orderSeq); else next.add(orderSeq);
      return next;
    });
  }

  const orders = rows ? groupOrders(rows) : null;
  const targetCnt = orders ? orders.filter((o) => o.selectable).length : 0;

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>부품수주 후속 진행 대상</h1>
      <p className={styles.sub}>
        전자결재 승인이 완료된 부품 국내수주 중 미출고 잔량이 있는 건입니다.
        자동 진행 대상은 미출고 라인이 전부 부품배관창고이고 재고가 충족된 수주만입니다.
      </p>

      <Filters months={months} onMonthsChange={setMonths} onQuery={handleQuery} loading={loading} />

      {meta && orders && (
        <p className={styles.sub}>
          수주 {orders.length}건 · 라인 {meta.rowCount}건 · 대상 {targetCnt}건 · {meta.elapsedMs}ms
        </p>
      )}

      <div className={styles.runBar}>
        <button
          type="button"
          className={styles.runBtn}
          disabled
          title="쓰기 게이트 OFF — 일괄 진행은 Phase 2(거래명세서 실행기)에서 활성화됩니다"
        >
          일괄 진행 ({selected.size}건 선택)
        </button>
      </div>

      <TargetGrid rows={rows} loading={loading} error={error} selected={selected} onToggle={handleToggle} />
    </div>
  );
}
