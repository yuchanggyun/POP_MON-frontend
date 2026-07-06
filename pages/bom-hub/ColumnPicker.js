// 표시 컬럼 선택 패널 (Task 8 §F) — 좌측 최외곽, 기본 접힘. 상태(visibleKeys)는 index.js가 관리.
import { useState } from 'react';
import styles from './BomHub.module.css';
import { PBOM_GRID_COLS } from '../../lib/bomHubCodes.mjs';

const MIN_KEEP_KEY = 'ItemNo'; // 전체해제 시에도 최소 1개(자재번호) 강제 유지 — 빈 그리드 방지

export default function ColumnPicker({ visibleKeys, onChange }) {
  const [collapsed, setCollapsed] = useState(true); // 기본: 접힘 (화면 공간 절약)
  const effectiveKeys = visibleKeys ?? new Set(PBOM_GRID_COLS.map((c) => c.key));

  const toggle = (key) => {
    const next = new Set(effectiveKeys);
    if (next.has(key)) next.delete(key); else next.add(key);
    if (next.size === 0) next.add(MIN_KEEP_KEY);
    onChange(next);
  };
  const selectAll = () => onChange(new Set(PBOM_GRID_COLS.map((c) => c.key)));
  const deselectAll = () => onChange(new Set([MIN_KEEP_KEY]));

  if (collapsed) {
    return (
      <button type="button" className={styles.colPickerCollapsed} onClick={() => setCollapsed(false)} title="표시 컬럼 펼치기">
        <span className={styles.colPickerVertLabel}>컬럼</span>
      </button>
    );
  }

  return (
    <div className={styles.colPicker}>
      <div className={styles.colPickerHeader}>
        <span>표시 컬럼</span>
        <button type="button" onClick={() => setCollapsed(true)} title="접기">◀</button>
      </div>
      <div className={styles.colPickerActions}>
        <button type="button" onClick={selectAll}>전체선택</button>
        <button type="button" onClick={deselectAll}>전체해제</button>
      </div>
      <div className={styles.colPickerList}>
        {PBOM_GRID_COLS.map((c) => (
          <label key={c.key} className={styles.colPickerItem}>
            <input type="checkbox" checked={effectiveKeys.has(c.key)} onChange={() => toggle(c.key)} />
            <span>{c.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
