// 점프 수신 그리드 — BOMHub에서 넘어온 BOM 행을 구매요청 라인(JUMP_GRID_COLS 72열)으로 프리로드 표시.
// 읽기 전용(이번 태스크). 인라인 편집 셀은 Task 12에서 추가한다(여기선 값만 렌더).
// visibleCols는 이번엔 전체 컬럼 고정 — ColumnPicker(표시열 선택)는 YAGNI로 도입하지 않는다.
import styles from './PuPoReq.module.css';
import { JUMP_GRID_COLS } from '../../lib/puPoReqCodes.mjs';

// 값 표시 — null/undefined는 빈칸. 표시 목적이라 원값을 문자열화(숫자 포맷은 Task 12 편집셀에서 함께 정리).
function fmt(v) {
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
        <span className={styles.readonlyNote}> · 읽기 전용 (편집은 Task 12에서 활성)</span>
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
