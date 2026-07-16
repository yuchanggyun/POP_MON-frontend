import { useState } from 'react';
import Filters from './Filters';
import TargetGrid from './TargetGrid';
import styles from './SlPartsAuto.module.css';

export default function SlPartsAutoPage() {
  const [months, setMonths] = useState(12);
  const [rows, setRows] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [meta, setMeta] = useState(null);

  async function handleQuery() {
    setLoading(true);
    setError('');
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

  const shortCnt = rows ? rows.filter((r) => r.badge === 'short').length : 0;

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>부품수주 후속 진행 대상</h1>
      <p className={styles.sub}>
        전자결재 승인이 완료된 부품 국내수주 중 아직 거래명세서로 나가지 않은 잔량입니다.
        재고가 부족한 행은 선택할 수 없습니다.
        선택 기능은 다음 단계(일괄 진행)에서 활성화됩니다.
      </p>

      <Filters months={months} onMonthsChange={setMonths} onQuery={handleQuery} loading={loading} />

      {meta && (
        <p className={styles.sub}>
          {meta.rowCount}건 · {meta.elapsedMs}ms
          {shortCnt > 0 && ` · 재고부족 ${shortCnt}건`}
        </p>
      )}

      <TargetGrid rows={rows} loading={loading} error={error} />
    </div>
  );
}
