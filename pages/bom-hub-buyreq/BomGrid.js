// 자재생산BOM 플랫 그리드 — BOMLevel 들여쓰기 + Lua 후처리 행 색상(rowColor, POYn 기반) + 표시/폭 조절.
// /bom-hub의 BomGrid.js를 이식하되, buyreq 컬럼 정의(BOM_GRID_COLS)는 kind/flag 대신 align='right'만 가진다.
import { useEffect, useMemo, useRef, useState } from 'react';
import styles from './BomHubBuyReq.module.css';
import { BOM_GRID_COLS, rowColor, normalizeFlag, selEligible, FLAG_COLS } from '../../lib/bomHubBuyReqCodes.mjs';

// procSave(§4.1 evdm_SPDPBOMProcSave) 편집 대상 필드 — write.ts ACTION_SPECS.procSave와 정렬.
// 게이트 ON + 해당 컬럼이 표시 중일 때만 편집 셀로 렌더(비표시 컬럼은 편집 불가).
const FLAG_EDIT = new Set(['POYn', 'PDYn', 'ConsignedMatYN', 'IsStop']);
const TEXT_EDIT = new Set(['PORemark', 'MRemark', 'IsStopRemark', 'SupplyInfo', 'ProdItemNo', 'ProcItemNo']);
const INT_EDIT = new Set(['ProcSeq', 'AttrMfgSeq', 'ParentProcSeq']);
const bomKey = (r) => `${r.BomOrderSeq}:${r.BomOrderSerl}`;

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

export default function BomGrid({
  rows, loading, error, visibleCols, writeEnabled = false, bomEdits, onBomEdit,
  selKeys, onToggleSel,
}) {
  const [widths, setWidths] = useState(initialWidths);
  const tableRef = useRef(null);
  const dragCleanupRef = useRef(null);

  // 편집 셀 렌더 — writeEnabled + 편집대상 컬럼일 때만. 편집값은 bomEdits(키 BomOrderSeq:BomOrderSerl)에 수집.
  const editableCell = (r, col) => {
    if (!writeEnabled || !onBomEdit) return null;
    const key = bomKey(r);
    const edited = bomEdits?.get(key);
    const dirty = edited && edited[col.key] !== undefined;
    const cls = `${styles.cellEdit} ${dirty ? styles.cellDirty : ''}`;
    if (FLAG_EDIT.has(col.key)) {
      const cur = edited?.[col.key] ?? (normalizeFlag(r[col.key]) ? '1' : '0');
      return (
        <td key={col.key} style={{ textAlign: 'center' }} className={dirty ? styles.cellDirty : ''}>
          <input type="checkbox" checked={cur === '1'}
                 onChange={(e) => onBomEdit(key, { [col.key]: e.target.checked ? '1' : '0' })} />
        </td>
      );
    }
    if (INT_EDIT.has(col.key)) {
      const cur = edited?.[col.key] ?? (r[col.key] ?? '');
      return (
        <td key={col.key} className={cls}>
          <input type="number" min="0" step="1" value={cur}
                 onChange={(e) => onBomEdit(key, { [col.key]: e.target.value })} />
        </td>
      );
    }
    if (TEXT_EDIT.has(col.key)) {
      const cur = edited?.[col.key] ?? (r[col.key] ?? '');
      return (
        <td key={col.key} className={cls}>
          <input type="text" value={cur}
                 onChange={(e) => onBomEdit(key, { [col.key]: e.target.value })} />
        </td>
      );
    }
    return null;
  };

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
    // colgroup 선두에 Sel 컬럼용 <col>이 1개 더 있으므로 데이터 컬럼 i의 실제 <col>은 [i+1] (off-by-one 보정).
    const colEl = tableRef.current?.querySelectorAll('col')[colIdx + 1] ?? null;
    let finalWidth = startWidth;
    const startTableWidth = tableRef.current?.offsetWidth ?? 0; // 드래그 중 테이블도 함께 넓혀 col 변경이 보이도록
    document.body.style.userSelect = 'none';
    const onMove = (ev) => {
      finalWidth = Math.max(40, startWidth + (ev.clientX - startX));
      if (colEl) colEl.style.width = `${finalWidth}px`;
      if (tableRef.current) tableRef.current.style.width = `${startTableWidth + (finalWidth - startWidth)}px`;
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

  // 테이블 총 너비 = Sel(40) + 표시 col 합. table-layout:fixed엔 명시 너비를 줘야 col 리사이즈가
  // 컨테이너 폭에 갇히지 않고 반영된다(넘치면 gridWrap overflow:auto가 스크롤).
  const totalWidth = 40 + cols.reduce((s, c) => s + (widths[c.key] ?? DEFAULT_COL_WIDTH), 0);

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
      <table ref={tableRef} className={styles.grid} style={{ tableLayout: 'fixed', width: totalWidth }}>
        <colgroup>
          <col style={{ width: 40 }} />
          {cols.map((c) => <col key={c.key} style={{ width: widths[c.key] ?? DEFAULT_COL_WIDTH }} />)}
        </colgroup>
        <thead>
          <tr>
            <th className={styles.checkCol}>Sel</th>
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
            const key = bomKey(r);
            const eligible = selEligible(r);
            const checked = !!selKeys?.has(key);
            return (
              <tr key={`${r.Chknum}-${r.ItemNo}-${i}`} style={{ background: bg ?? undefined }}>
                <td className={styles.checkCol}>
                  <input type="checkbox" checked={checked} disabled={!eligible}
                         title={eligible ? '구매요청 점프 대상으로 선택' : '품의점프 비자격'}
                         onChange={() => { if (eligible) onToggleSel?.(key, r); }} />
                </td>
                {cols.map((col) => {
                  const edit = editableCell(r, col);
                  if (edit) return edit;
                  // ERP CellType=4 플래그 컬럼(구매여부/구매중단 등)은 조회모드에서도 텍스트가 아닌
                  // 읽기전용 체크박스로 표현(원본 화면 충실 — probe §3.1). 값 = normalizeFlag(패딩 내성).
                  if (FLAG_COLS.has(col.key)) {
                    // 읽기전용이되 'disabled'(회색 비활성)로 보이지 않게 — pointerEvents:none로 상호작용만 차단.
                    return (
                      <td key={col.key} style={{ textAlign: 'center' }}>
                        <input type="checkbox" checked={normalizeFlag(r[col.key])} readOnly
                               style={{ pointerEvents: 'none' }} aria-label={col.label} title={col.label} />
                      </td>
                    );
                  }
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
