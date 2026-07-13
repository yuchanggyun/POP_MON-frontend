// MRP 시뮬 결과 그리드 — 조회 전용. SIM_COLS 순서 렌더.
// SIM_COLS는 순수 모듈 mrpSimCodes.mjs에서 import — 서버 전용 mrpSim.mjs를 import하면 mssql이 번들에 끌려옴.
import styles from './BomHubMrpSim.module.css';
import { SIM_COLS } from '../../lib/mrpSimCodes.mjs';
import { fmtQty } from '../../lib/mrpCodes.mjs';

export default function SimResultGrid({ rows, loading, error }) {
  if (error) return <div className={styles.error}>{error}</div>;
  if (loading) return <div className={styles.loading}><span className={styles.spinner} />시뮬레이션 계산 중… (자재 전개·재고 계산, 수 초)</div>;
  if (!rows) return <div className={styles.empty}>호기를 선택하고 [시뮬레이션 실행]을 누르세요</div>;
  if (rows.length === 0) return <div className={styles.empty}>집계할 구매 자재가 없습니다 (선택 호기가 MRP 대상인지 확인)</div>;
  return (
    <table className={styles.grid}>
      <thead><tr>{SIM_COLS.map((c) => <th key={c.key} className={c.kind === 'num' ? styles.num : ''}>{c.label}</th>)}</tr></thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={`${r.ItemNo}-${i}`}>
            {SIM_COLS.map((c) => <td key={c.key} className={c.kind === 'num' ? styles.num : ''}>{c.kind === 'num' ? fmtQty(r[c.key]) : r[c.key]}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
