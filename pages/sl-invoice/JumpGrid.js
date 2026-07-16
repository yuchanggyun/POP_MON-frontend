// 점프 수신 그리드 — BOMHub에서 넘어온 BOM 행을 거래명세서 라인(JUMP_GRID_COLS 28열)으로 프리로드 표시.
// Task 6은 읽기 전용 — 인라인 편집은 쓰기 배선(Task 9)에서 도입한다(YAGNI: 지금 편집셀을 만들면
// 저장 경로가 없어 편집이 조용히 소실된다). visibleCols는 전체 컬럼 고정 — ColumnPicker는 미도입.
import styles from './SlInvoice.module.css';
import { JUMP_GRID_COLS } from '../../lib/slInvoiceCodes.mjs';

// 값 표시 — null/undefined는 빈칸. 표시 목적이라 원값을 문자열화.
// 배열은 조회 SP 중복 SELECT 산물(§6.1 `Spec` 2회 방출)이라 마지막 스칼라로 접는다.
function fmt(v) {
  if (Array.isArray(v)) v = v[v.length - 1];
  if (v === null || v === undefined) return '';
  return String(v);
}

export default function JumpGrid({ rows, meta, loading, error }) {
  if (error) return <div className={styles.error}>{error}</div>;
  if (loading) return <div className={styles.loading}><span className={styles.spinner} /> 점프 데이터 조회 중…</div>;
  if (!rows) return <div className={styles.empty}>점프 수신 데이터를 불러오는 중입니다…</div>;
  if (rows.length === 0) {
    return <div className={styles.empty}>점프 수신 행이 없습니다 (선택 행이 조회 결과에 없음)</div>;
  }

  const elapsed = meta && Number.isFinite(meta.elapsedMs) ? Math.round(meta.elapsedMs / 100) / 10 : null;

  return (
    <div className={styles.gridArea}>
      <div className={styles.metaLine}>
        총 {rows.length.toLocaleString()}행
        {elapsed !== null ? ` · 조회 ${elapsed}s` : ''}
        <span className={styles.readonlyNote}> · 조회 전용 (쓰기 게이트 OFF)</span>
      </div>
      <div className={styles.gridWrap}>
        <table className={styles.grid}>
          <thead>
            <tr>{JUMP_GRID_COLS.map((c) => <th key={c.key}>{c.label}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {JUMP_GRID_COLS.map((c) => (
                  <td key={c.key} className={c.align === 'right' ? styles.num : ''}>{fmt(r[c.key])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
