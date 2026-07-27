// 행 세부창 (Task 10 §D) — BomGrid 행 클릭 시 PBOM_GRID_COLS 97개 전체를 원본 ColSeq 순서로 표시.
// 조회 전용(추가 API 호출 없음, row prop 그대로 렌더). 닫기: ✕ 버튼 / 오버레이 클릭 / ESC.
import { useEffect } from 'react';
import styles from './BomHubQuery.module.css';
import { PBOM_GRID_COLS, pbomRowColor } from '../../lib/bomHubCodes.mjs';
import { LEGEND, fmtNum } from './BomGrid';

/** pbomRowColor 색값 → 범례 라벨 (없으면 '기본') */
function legendLabel(color) {
  if (!color) return '기본';
  const hit = LEGEND.find(([c]) => c === color);
  return hit ? hit[1] : '기본';
}

/** 컬럼 kind별 값 포맷 — flag=●/○, num=콤마, 빈 값='—' */
function fmtDetailValue(col, v) {
  if (col.kind === 'flag') return v ? '●' : '○';
  if (v === null || v === undefined || v === '') return '—';
  if (col.kind === 'num') {
    const s = fmtNum(v);
    return s === '' ? '—' : s;
  }
  return String(v);
}

export default function RowDetailModal({ row, onClose }) {
  // ESC 키 닫기 — row가 있을 때만 리스너 등록, cleanup 필수 (unmount·row 변경 시 잔존 방지)
  useEffect(() => {
    if (!row) return undefined;
    const onKeyDown = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [row, onClose]);

  if (!row) return null;

  const color = pbomRowColor(row);

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={styles.modalBox} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <span className={styles.modalTitle}>
            {row.ItemNo} — {row.ItemName}
            <span className={styles.legendChip} style={{ marginLeft: 10 }}>
              <span className={styles.legendSwatch} style={{ background: color ?? '#fff' }} />
              {legendLabel(color)}
            </span>
          </span>
          <button type="button" onClick={onClose} title="닫기">✕</button>
        </div>
        <div className={styles.modalBody}>
          {PBOM_GRID_COLS.map((c) => (
            <div key={c.key} className={styles.modalItem}>
              <span className={styles.modalLabel}>{c.label}</span>
              <span className={styles.modalValue}>{fmtDetailValue(c, row[c.key])}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
