// 자재생산BOM 플랫 그리드 — BOMLevel 들여쓰기 + 읽기전용 뱃지 + Lua 후처리 행 색상.
import styles from './BomHub.module.css';
import { pbomRowColor } from '../../lib/bomHubCodes.mjs';

/** 범례 — pbomRowColor 규칙 순서와 동일 (마지막 항목이 최우선) */
const LEGEND = [
  ['#FDE9D9', '비구매'],
  ['#FFFF99', '품의미완'],
  ['#66FF99', '입고대기'],
  ['#FFFFFF', '완료·중단'],
  ['#F5F5F5', '출하완료분'],
  ['#F61D52', '계획일자요청'],
];

const COLS = [
  ['SortKey', 'Sort', 'num'], ['SpecDetailName', '관리그룹'], ['SpecDetailNameK', '사양설명'],
  ['PQty', '사양수량', 'num'], ['BOMLevel', 'BOM레벨'], ['BomOrderSerl', '항번', 'num'],
  ['PItemNo', '사양품번'], ['ParentPartNo', '모품번'], ['ItemNo', '자재번호'],
  ['ItemName', '품명'], ['Spec', '규격'], ['UnitName', '단위'],
  ['Qty', '수량', 'num'], ['NeedQty1', '소요수량', 'num'],
  ['POYn', '구매여부', 'flag'], ['ConsignedMatYN', '유상사급', 'flag'], ['IsStop', '구매중단', 'flag'],
  ['RequestDate', '구매계획일자'], ['PDYn', '생산BOM', 'flag'], ['MatYn', '불출', 'flag'],
  ['IOChkUserName', '불출자'], ['StkQty', '재고', 'num'], ['RevQty', '리비전재고', 'num'],
];

function indentOf(bomLevel) {
  return ((String(bomLevel ?? '').split('-').length - 1) * 14);
}
function fmtNum(v) {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) : String(v);
}

export default function BomGrid({ rows, loading, error }) {
  if (error) return <div className={styles.error}>{error}</div>;
  if (loading) return <div className={styles.loading}><span className={styles.spinner} /> 자재생산BOM 조회 중… (약 10~15초 소요)</div>;
  if (!rows) return <div className={styles.empty}>좌측에서 생산계획(호기)을 선택하세요</div>;
  if (rows.length === 0) return <div className={styles.empty}>해당 조건의 BOM 데이터가 없습니다</div>;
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
      <table className={styles.grid}>
        <thead><tr>{COLS.map(([k, label]) => <th key={k}>{label}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => {
            const c = pbomRowColor(r);
            return (
              <tr key={`${r.BomOrderSeq}-${r.BomOrderSerl}-${i}`}
                style={{ background: c ?? undefined, color: c === '#F61D52' ? '#fff' : undefined }}>
                {COLS.map(([k, , kind]) => {
                  if (kind === 'flag') {
                    return <td key={k} style={{ textAlign: 'center' }}>
                      <span className={r[k] ? styles.badgeOn : styles.badgeOff}>{r[k] ? '●' : '○'}</span>
                    </td>;
                  }
                  if (k === 'ItemNo') {
                    return <td key={k} style={{ paddingLeft: 8 + indentOf(r.BOMLevel) }}>{r[k]}</td>;
                  }
                  return <td key={k} className={kind === 'num' ? styles.num : ''}>{kind === 'num' ? fmtNum(r[k]) : r[k]}</td>;
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
