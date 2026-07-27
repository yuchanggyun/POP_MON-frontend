// 자재생산BOM 플랫 그리드 — BOMLevel 들여쓰기 + 읽기전용 뱃지 + Lua 후처리 행 색상.
// Task 8: 원본 ERP 그리드 전체 컬럼(PBOM_GRID_COLS, 97개) + 마우스 컬럼 폭 조절 + 표시 컬럼 선택 연동.
// Task 10: 표시 컬럼을 순서 있는 배열(visibleCols)로 렌더 + 행 클릭 세부창 연동.
import { useEffect, useMemo, useRef, useState } from 'react';
import styles from './BomHubQuery.module.css';
import { PBOM_GRID_COLS, pbomRowColor } from '../../lib/bomHubCodes.mjs';

/** 범례 — pbomRowColor 규칙 순서와 동일 (마지막 항목이 최우선). RowDetailModal도 재사용 (export). */
export const LEGEND = [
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
/** 콤마 포맷 (RowDetailModal도 재사용 — export) */
export function fmtNum(v) {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) : String(v);
}

const initialWidths = () => Object.fromEntries(PBOM_GRID_COLS.map((c) => [c.key, c.width]));
// key→컬럼정의 조회 테이블 (Task 10 §B) — PBOM_GRID_COLS는 불변이므로 모듈 스코프에서 1회만 생성
const COL_BY_KEY = Object.fromEntries(PBOM_GRID_COLS.map((c) => [c.key, c]));

export default function BomGrid({ rows, loading, error, visibleCols, onRowClick }) {
  // 컬럼 폭(마우스 리사이즈) — key 기반 객체로 관리해 표시/숨김 토글·순서변경에도 폭 유지 (Task 8 §D/§F, Task 10 §B)
  const [widths, setWidths] = useState(initialWidths);
  const tableRef = useRef(null); // 드래그 중 <col> DOM 직접 갱신용 (state 미경유 — 전체 재렌더 방지)
  const dragCleanupRef = useRef(null); // 진행 중 드래그의 리스너 해제 함수 (unmount 시 잔존 방지)

  // 표시 컬럼 — visibleCols(배열) 순서 그대로 렌더 (Task 10 §B, 알 수 없는 key는 방어적으로 무시)
  const cols = useMemo(
    () => visibleCols.map((k) => COL_BY_KEY[k]).filter(Boolean),
    [visibleCols],
  );

  // unmount 시 잔존 mousemove/mouseup 리스너 정리 (드래그 도중 화면 전환 대비)
  useEffect(() => () => { dragCleanupRef.current?.(); }, []);

  if (error) return <div className={styles.error}>{error}</div>;
  if (loading) return <div className={styles.loading}><span className={styles.spinner} /> 자재생산BOM 조회 중… (약 10~15초 소요)</div>;
  if (!rows) return <div className={styles.empty}>좌측에서 사양·주문(생산계획)·관리그룹을 모두 선택하세요</div>;
  if (rows.length === 0) return <div className={styles.empty}>해당 조건의 BOM 데이터가 없습니다</div>;

  // 마우스 드래그로 컬럼 폭 조절 (Task 8 §D + 리뷰 반영: 드래그 중 DOM 직결, mouseup에만 state 커밋)
  const startResize = (key, colIdx) => (e) => {
    e.preventDefault();
    e.stopPropagation(); // 리사이즈 핸들 조작이 행 클릭(onRowClick)으로 오발화하지 않도록 (Task 10 §D)
    const startX = e.clientX;
    const startWidth = widths[key] ?? 80;
    // colgroup의 해당 <col> — 드래그 중에는 이 DOM 폭만 직접 갱신 (6,725행×97컬럼 재렌더 회피)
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
      setWidths((w) => ({ ...w, [key]: finalWidth })); // 최종 폭만 state 커밋 (표시/숨김 토글 후에도 유지)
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
          {cols.map((c) => <col key={c.key} style={{ width: widths[c.key] ?? c.width }} />)}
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
            const c = pbomRowColor(r);
            return (
              <tr key={`${r.Chknum}-${r.ItemNo}-${i}`} className={styles.rowClickable}
                onClick={() => onRowClick?.(r)}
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
