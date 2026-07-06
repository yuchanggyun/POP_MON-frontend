// 좌측 패널(사업부문/차종/생산계획) + 상단 필터 바. 조회 전용.
import styles from './BomHub.module.css';
import { PO_STATUS } from '../../lib/bomHubCodes.mjs'; // 순수 상수 — 서버 전용 bomHub.mjs를 import하면 mssql이 번들에 끌려옴

export function LeftPane({ specs, bizUnit, onBizUnit, selectedSpec, onSpec, orders, selectedOrder, onOrder, inOutCheckYN, onInOutCheckYN }) {
  const bizUnits = [...new Map(specs.map((s) => [s.BizUnit, s.BizUnitName])).entries()];
  const specRows = specs.filter((s) => s.BizUnit === bizUnit);
  return (
    <div className={styles.leftPane}>
      <label>사업부문{' '}
        <select value={bizUnit} onChange={(e) => onBizUnit(Number(e.target.value))}>
          {bizUnits.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
        </select>
      </label>
      <label><input type="checkbox" checked={inOutCheckYN} onChange={(e) => onInOutCheckYN(e.target.checked)} /> 출하완료제외</label>
      <div className={styles.specList}>
        <table className={styles.grid}><thead><tr><th>#</th><th>사양구조명</th></tr></thead>
          <tbody>
            {specRows.map((s, i) => (
              <tr key={s.SpecSeq} className={s.SpecSeq === selectedSpec ? styles.rowSelected : ''}
                  onClick={() => onSpec(s.SpecSeq)} style={{ cursor: 'pointer' }}>
                <td className={styles.num}>{i + 1}</td><td>{s.SpecName}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={styles.orderList}>
        <table className={styles.grid}><thead><tr><th>생산계획번호</th><th>제품명</th><th>제작번호</th></tr></thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.OrderInfoSeq} className={o.OrderInfoSeq === selectedOrder?.OrderInfoSeq ? styles.rowSelected : ''}
                  onClick={() => onOrder(o)} style={{ cursor: 'pointer' }}>
                <td>{o.ProdPlanNo}</td><td>{o.ModelName}</td><td>{o.SerialNo}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function FilterBar({ filters, onChange, disabled }) {
  const set = (k, v) => onChange({ ...filters, [k]: v });
  return (
    <div className={styles.filterBar}>
      <label><input type="checkbox" disabled={disabled} checked={filters.poYn} onChange={(e) => set('poYn', e.target.checked)} /> 구매대상</label>
      <label><input type="checkbox" disabled={disabled} checked={filters.isStop} onChange={(e) => set('isStop', e.target.checked)} /> 구매중단제외</label>
      <label><input type="checkbox" disabled={disabled} checked={filters.poChk} onChange={(e) => set('poChk', e.target.checked)} /> 누적조회</label>
      <span>구매진행상황:</span>
      {PO_STATUS.map((s) => (
        <label key={s.value}>
          <input type="radio" name="poStatus" disabled={disabled}
                 checked={filters.poStatus === s.value} onChange={() => set('poStatus', s.value)} /> {s.label}
        </label>
      ))}
    </div>
  );
}
