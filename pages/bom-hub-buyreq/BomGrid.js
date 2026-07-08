// 자재생산BOM 플랫 그리드 — BOMLevel 들여쓰기 + Lua 후처리 행 색상(rowColor, POYn 기반) + 표시/폭 조절.
// /bom-hub의 BomGrid.js를 이식하되, buyreq 컬럼 정의(BOM_GRID_COLS)는 kind/flag 대신 align='right'만 가진다.
import { useEffect, useMemo, useRef, useState } from 'react';
import styles from './BomHubBuyReq.module.css';
import { BOM_GRID_COLS, rowColor } from '../../lib/bomHubBuyReqCodes.mjs';

/** 범례 — rowColor 규칙(probe §3.2 Lua, POYn 기반)과 동일. */
export const LEGEND = [
  ['#FDE9D9', '비구매대상'],
  ['#66FF99', '구매대상'],
];

const DEFAULT_COL_WIDTH = 110; // BOM_GRID_COLS엔 실측 width가 없어(probe 미기재) 공통 기본폭 사용

function indentOf(bomLevel) {
  return ((String(bomLevel ?? '').split('-').length - 1) * 14);
}
/** 콤마 포맷 */
export function fmtNum(v) {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) : String(v);
}

const initialWidths = () => Object.fromEntries(BOM_GRID_COLS.map((c) => [c.key, c.width ?? DEFAULT_COL_WIDTH]));
const COL_BY_KEY = Object.fromEntries(BOM_GRID_COLS.map((c) => [c.key, c]));

export default function BomGrid({ rows, loading, error, visibleCols }) {
  const [widths, setWidths] = useState(initialWidths);
  const tableRef = useRef(null);
  const dragCleanupRef = useRef(null);

  // 표시 컬럼 — visibleCols(배열) 순서 그대로 렌더 (알 수 없는 key는 방어적으로 무시)
  const cols = useMemo(
    () => visibleCols.map((k) => COL_BY_KEY[k]).filter(Boolean),
    [visibleCols],
  );

  useEffect(() => () => { dragCleanupRef.current?.(); }, []);

  if (error) return <div className={styles.error}>{error}</div>;
  if (loading) return <div className={styles.loading}><span className={styles.spinner} /> 자재생산BOM 조회 중… (선택 호기 수에 따라 수 초~수십 초 소요)</div>;
  if (!rows) return <div className={styles.empty}>제품을 선택하고 [자재생산BOM조회]를 누르세요</div>;
  if (rows.length === 0) return <div className={styles.empty}>해당 조건의 자재생산BOM 데이터가 없습니다</div>;

  // 마우스 드래그로 컬럼 폭 조절 (드래그 중 DOM 직결, mouseup에만 state 커밋)
  const startResize = (key, colIdx) => (e) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = widths[key] ?? DEFAULT_COL_WIDTH;
    const colEl = tableRef.current?.querySelectorAll('col')[colIdx] ?? null;
    let finalWidth = startWidth;
    document.body.style.userSelect = 'none';
    const onMove = (ev) => {
      finalWidth = Math.max(40, startWidth + (ev.clientX - startX));
      if (colEl) colEl.style.width = `${finalWidth}px`;
    };
    const cleanup = () => {
      document.body.style.userSelect = '';
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      dragCleanupRef.current = null;
    };
    const onUp = () => {
      cleanup();
      setWidths((w) => ({ ...w, [key]: finalWidth }));
    };
    dragCleanupRef.current = cleanup;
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
      <table ref={tableRef} className={styles.grid} style={{ tableLayout: 'fixed' }}>
        <colgroup>
          {cols.map((c) => <col key={c.key} style={{ width: widths[c.key] ?? DEFAULT_COL_WIDTH }} />)}
        </colgroup>
        <thead>
          <tr>
            {cols.map((c, i) => (
              <th key={c.key} className={styles.thResizable}>
                <span className={styles.thLabel}>{c.label}</span>
                <span className={styles.resizer} onMouseDown={startResize(c.key, i)} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const bg = rowColor(r);
            return (
              <tr key={`${r.Chknum}-${r.ItemNo}-${i}`} style={{ background: bg ?? undefined }}>
                {cols.map((col) => {
                  const alignRight = col.align === 'right';
                  if (col.key === 'ItemNo') {
                    return <td key={col.key} style={{ paddingLeft: 8 + indentOf(r.BOMLevel) }}>{r[col.key]}</td>;
                  }
                  return <td key={col.key} className={alignRight ? styles.num : ''}>{alignRight ? fmtNum(r[col.key]) : r[col.key]}</td>;
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
