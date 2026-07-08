// 좌측 필터 패널 — 사업부문 콤보 · 출하완료제외 · 구매 필터 3종 · 구매진행상황 라디오 6종 · 사양구조명 리스트. 조회 전용.
// /bom-hub의 LeftPane+FilterBar를 한 패널로 합친 구조. 순수 상수만 import — 서버 전용 bomHubBuyReq.mjs를 import하면 mssql이 번들에 끌려옴.
import styles from './BomHubBuyReq.module.css';
import { PO_STATUS_OPTIONS } from '../../lib/bomHubBuyReqCodes.mjs';

const ALL_BIZ = 0; // DEFAULTS.bizUnit — Evdm_SPDSpecMQuery가 BizUnit=0을 '전체'로 해석 (probe §1.1)

export default function FilterPanel({
  specs, bizUnit, onBizUnit, selectedSpec, onSpec,
  inOutCheckYN, onInOutCheckYN, filters, onFilters,
}) {
  // 사업부문 콤보 — specs의 실 BizUnit 목록 앞에 '전체'(0) 추가
  const bizUnits = [...new Map(specs.map((s) => [s.BizUnit, s.BizUnitName])).entries()];
  // bizUnit=0이면 전체 사양 노출, 아니면 해당 사업부문만
  const specRows = bizUnit === ALL_BIZ ? specs : specs.filter((s) => s.BizUnit === bizUnit);
  const setFilter = (k, v) => onFilters({ ...filters, [k]: v });

  return (
    <div className={styles.filterPanel}>
      <div className={styles.filterControls}>
        <div className={styles.filterRow}>
          <label>사업부문{' '}
            <select value={bizUnit} onChange={(e) => onBizUnit(Number(e.target.value))}>
              <option value={ALL_BIZ}>전체</option>
              {bizUnits.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
            </select>
          </label>
          <label><input type="checkbox" checked={inOutCheckYN} onChange={(e) => onInOutCheckYN(e.target.checked)} /> 출하완료제외</label>
        </div>

        <div className={styles.filterRow}>
          <label><input type="checkbox" checked={filters.poYn} onChange={(e) => setFilter('poYn', e.target.checked)} /> 구매대상</label>
          <label><input type="checkbox" checked={filters.isStop} onChange={(e) => setFilter('isStop', e.target.checked)} /> 구매중단제외</label>
          <label><input type="checkbox" checked={filters.poChk} onChange={(e) => setFilter('poChk', e.target.checked)} /> 누적조회</label>
        </div>

        <div className={styles.filterRow}>
          <span className={styles.filterGroupLabel}>구매진행상황</span>
          {PO_STATUS_OPTIONS.map((s) => (
            <label key={s.value}>
              <input type="radio" name="poStatus"
                     checked={filters.poStatus === s.value} onChange={() => setFilter('poStatus', s.value)} /> {s.label}
            </label>
          ))}
        </div>
      </div>

      <div className={styles.specList}>
        <table className={styles.grid}><thead><tr><th>#</th><th>사양구조명</th></tr></thead>
          <tbody>
            {specRows.map((s, i) => (
              <tr key={s.SpecSeq} className={s.SpecSeq === selectedSpec?.SpecSeq ? styles.rowSelected : ''}
                  onClick={() => onSpec(s)} style={{ cursor: 'pointer' }}>
                <td className={styles.num}>{i + 1}</td><td>{s.SpecName}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
