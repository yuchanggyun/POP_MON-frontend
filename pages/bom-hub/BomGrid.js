// 자재생산BOM 플랫 그리드 — BOMLevel 들여쓰기 + 읽기전용 뱃지 + Lua 후처리 행 색상.
// Task 8: 원본 ERP 그리드 전체 컬럼(PBOM_GRID_COLS, 97개) + 마우스 컬럼 폭 조절 + 표시 컬럼 선택 연동.
import { useState } from 'react';
import styles from './BomHub.module.css';
import { PBOM_GRID_COLS, pbomRowColor } from '../../lib/bomHubCodes.mjs';

/** 범례 — pbomRowColor 규칙 순서와 동일 (마지막 항목이 최우선) */
const LEGEND = [
  ['#FDE9D9', '비구매'],
  ['#FFFF99', '품의미완'],
  ['#66FF99', '입고대기'],
  ['#FFFFFF', '완료·중단'],
  ['#F5F5F5', '불출'], // 2026-07-06 정정: 기존 '출하완료분' 오표기 (InOutCheckYN 캡션 실측 = '불출')
  ['#F61D52', '계획일자요청'],
];

function indentOf(bomLevel) {
  return ((String(bomLevel ?? '').split('-').length - 1) * 14);
}
function fmtNum(v) {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) : String(v);
}

const initialWidths = () => Object.fromEntries(PBOM_GRID_COLS.map((c) => [c.key, c.width]));

export default function BomGrid({ rows, loading, error, visibleKeys }) {
  // 컬럼 폭(마우스 리사이즈) — key 기반 객체로 관리해 표시/숨김 토글에도 폭 유지 (Task 8 §D/§F)
  const [widths, setWidths] = useState(initialWidths);

  if (error) return <div className={styles.error}>{error}</div>;
  if (loading) return <div className={styles.loading}><span className={styles.spinner} /> 자재생산BOM 조회 중… (약 10~15초 소요)</div>;
  if (!rows) return <div className={styles.empty}>좌측에서 생산계획(호기)을 선택하세요</div>;
  if (rows.length === 0) return <div className={styles.empty}>해당 조건의 BOM 데이터가 없습니다</div>;

  const cols = visibleKeys ? PBOM_GRID_COLS.filter((c) => visibleKeys.has(c.key)) : PBOM_GRID_COLS;

  // 마우스 드래그로 컬럼 폭 조절 (Task 8 §D — 구현 방식 고정)
  const startResize = (key) => (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = widths[key] ?? 80;
    document.body.style.userSelect = 'none';
    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      setWidths((w) => ({ ...w, [key]: Math.max(40, startWidth + dx) }));
    };
    const onUp = () => {
      document.body.style.userSelect = '';
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  };

  return (
    <div className={styles.gridWrap}>
      <div className={styles.legend}>
        <span className={styles.legendLabel}>범례</span>
        {LEGEND.map(([c, label]) => (
          <span key={c} className={styles.legendChip}>
            <span className={styles.legendSwatch} style={{ background: c }} />{label}
          </span>
        ))}
      </div>
      <table className={styles.grid} style={{ tableLayout: 'fixed' }}>
        <colgroup>
          {cols.map((c) => <col key={c.key} style={{ width: widths[c.key] ?? c.width }} />)}
        </colgroup>
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c.key} className={styles.thResizable}>
                <span className={styles.thLabel}>{c.label}</span>
                <span className={styles.resizer} onMouseDown={startResize(c.key)} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const c = pbomRowColor(r);
            return (
              <tr key={`${r.Chknum}-${r.ItemNo}-${i}`}
                style={{ background: c ?? undefined, color: c === '#F61D52' ? '#fff' : undefined }}>
                {cols.map((col) => {
                  if (col.kind === 'flag') {
                    return <td key={col.key} style={{ textAlign: 'center' }}>
                      <span className={r[col.key] ? styles.badgeOn : styles.badgeOff}>{r[col.key] ? '●' : '○'}</span>
                    </td>;
                  }
                  if (col.key === 'ItemNo') {
                    return <td key={col.key} style={{ paddingLeft: 8 + indentOf(r.BOMLevel) }}>{r[col.key]}</td>;
                  }
                  return <td key={col.key} className={col.kind === 'num' ? styles.num : ''}>{col.kind === 'num' ? fmtNum(r[col.key]) : r[col.key]}</td>;
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
