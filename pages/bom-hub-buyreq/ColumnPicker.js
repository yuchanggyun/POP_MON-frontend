// 우측 컬럼리스트 패널 — "표시 중(순서 조정)" + "추가 가능"(체크로 추가) 2섹션. /bom-hub의 ColumnPicker 이식.
// 상태(visibleCols)는 index.js가 관리 — 이 컴포넌트는 props(visibleCols, onChange)만 받는 프레젠테이션 컴포넌트.
import { useState } from 'react';
import styles from './BomHubBuyReq.module.css';
import { BOM_GRID_COLS, DEFAULT_BOM_KEYS } from '../../lib/bomHubBuyReqCodes.mjs';

const COL_BY_KEY = Object.fromEntries(BOM_GRID_COLS.map((c) => [c.key, c]));

export default function ColumnPicker({ visibleCols, onChange }) {
  const [collapsed, setCollapsed] = useState(false); // 기본: 펼침

  const visibleSet = new Set(visibleCols);
  const addable = BOM_GRID_COLS.filter((c) => !visibleSet.has(c.key)); // ERP 원본 순서 그대로

  const moveUp = (idx) => {
    if (idx <= 0) return;
    const next = [...visibleCols];
    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
    onChange(next);
  };
  const moveDown = (idx) => {
    if (idx >= visibleCols.length - 1) return;
    const next = [...visibleCols];
    [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
    onChange(next);
  };
  const remove = (idx) => {
    if (visibleCols.length <= 1) return; // 최소 1개 유지 (빈 그리드 방지)
    onChange(visibleCols.filter((_, i) => i !== idx));
  };
  const add = (key) => {
    if (visibleSet.has(key)) return;
    onChange([...visibleCols, key]); // 맨 뒤에 추가
  };
  const resetDefault = () => onChange([...DEFAULT_BOM_KEYS]);

  if (collapsed) {
    return (
      <button type="button" className={styles.colPickerCollapsed} onClick={() => setCollapsed(false)} title="컬럼 리스트 펼치기">
        <span className={styles.colPickerVertLabel}>컬럼</span>
      </button>
    );
  }

  return (
    <div className={styles.colPicker}>
      <div className={styles.colPickerHeader}>
        <span>컬럼 리스트</span>
        <button type="button" onClick={() => setCollapsed(true)} title="접기">▶</button>
      </div>

      <div className={styles.colPickerSection}>
        <div className={styles.colPickerSectionTitle}>표시 중 (순서)</div>
        <div className={styles.colPickerList}>
          {visibleCols.map((key, idx) => {
            const col = COL_BY_KEY[key];
            if (!col) return null; // 방어: BOM_GRID_COLS에 없는 저장값
            return (
              <div key={key} className={styles.colPickerRow}>
                <button type="button" onClick={() => moveUp(idx)} disabled={idx === 0} title="위로 이동">▲</button>
                <button type="button" onClick={() => moveDown(idx)} disabled={idx === visibleCols.length - 1} title="아래로 이동">▼</button>
                <span className={styles.colPickerRowLabel}>{col.label}</span>
                <button type="button" onClick={() => remove(idx)} disabled={visibleCols.length <= 1} title="제거">✕</button>
              </div>
            );
          })}
        </div>
      </div>

      <div className={styles.colPickerSection}>
        <div className={styles.colPickerSectionTitle}>추가 가능</div>
        <div className={styles.colPickerList}>
          {addable.map((c) => (
            <label key={c.key} className={styles.colPickerItem}>
              <input type="checkbox" checked={false} onChange={() => add(c.key)} />
              <span>{c.label}</span>
            </label>
          ))}
        </div>
      </div>

      <button type="button" className={styles.colPickerReset} onClick={resetDefault}>기본 컬럼({DEFAULT_BOM_KEYS.length}개)</button>
    </div>
  );
}
